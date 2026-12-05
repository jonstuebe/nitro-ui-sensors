// One screen that exercises the whole nitro-ui-sensors API: availability,
// every sensor's listener at a chosen interval, the Motion & Fitness
// permission, and the typed error for an invalid interval.
import { useEffect, useMemo, useState } from 'react'
import { ScrollView, ScrollViewContent, TapGestureRecognizer, Text, useColorScheme, useSafeAreaInsets, View } from 'nitro-ui-renderer'
import {
  DEFAULT_INTERVAL_MS,
  getPermissionsAsync,
  isAvailableAsync,
  isSensorError,
  requestPermissionsAsync,
  SENSOR_TYPES,
  sensors,
  type DeviceMotionReading,
  type PermissionResponse,
  type Rotation,
  type SensorType,
  type Unsubscribe,
  type Vector3,
} from 'nitro-ui-sensors'

const titles: Record<SensorType, string> = {
  accelerometer: 'Accelerometer (g)',
  gyroscope: 'Gyroscope (rad/s)',
  magnetometer: 'Magnetometer (µT)',
  barometer: 'Barometer',
  'device-motion': 'Device motion',
}
// `undefined` leaves `intervalMs` out, so the listener uses DEFAULT_INTERVAL_MS.
const intervals = [100, 1000, 20, undefined] as const
type Interval = (typeof intervals)[number]
type StopWith = 'unsubscribe()' | 'remove()'

const n = (value: number, digits = 2) => (value >= 0 ? ' ' : '') + value.toFixed(digits)
const xyz = ({ x, y, z }: Vector3) => `x ${n(x)}  y ${n(y)}  z ${n(z)}`
const degrees = (radians: number) => (radians * 180) / Math.PI
const angles = ({ alpha, beta, gamma }: Rotation, convert: (value: number) => number) =>
  `α ${n(convert(alpha), 0)}°  β ${n(convert(beta), 0)}°  γ ${n(convert(gamma), 0)}°`

const describeMotion = (r: DeviceMotionReading) =>
  [
    `rotation  ${angles(r.rotation, degrees)}`,
    `rate      ${angles(r.rotationRate, (value) => value)}/s`,
    `gravity   ${xyz(r.gravity)} m/s²`,
    `user acc. ${xyz(r.acceleration)} m/s²`,
  ].join('\n')

const describePermission = (prefix: string, p: PermissionResponse) =>
  `${prefix}${p.status}, granted: ${p.granted}, can ask again: ${p.canAskAgain}, expires: ${p.expires}`

function useColors() {
  const dark = useColorScheme() === 'dark'
  return {
    label: dark ? 'white' : 'black',
    secondary: dark ? 0x9a9aa0ff : 0x6c6c70ff,
    fill: dark ? 0x2c2c2eff : 0xe5e5eaff,
    tint: dark ? 0x0a84ffff : 0x007affff,
  }
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  const colors = useColors()
  const gestures = useMemo(() => {
    const tap = new TapGestureRecognizer()
    tap.onTap = onPress
    return [tap]
  }, [onPress])
  return (
    <View
      layout={{ paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center' }}
      style={{ cornerRadius: 12, background: colors.fill }}
      gestureRecognizers={gestures}
    >
      <Text fontSize={17} color={colors.tint}>{label}</Text>
    </View>
  )
}

function Section({ title }: { title: string }) {
  const colors = useColors()
  return (
    <Text fontSize={13} color={colors.secondary} layout={{ marginTop: 8 }}>
      {title.toUpperCase()}
    </Text>
  )
}

function Body({ children }: { children: string }) {
  const colors = useColors()
  return <Text fontSize={15} color={colors.label}>{children}</Text>
}

/** One sensor: whether it's there, a toggle, and its latest reading and rate. */
function SensorRow({ sensor, intervalMs, stopWith }: { sensor: SensorType; intervalMs: Interval; stopWith: StopWith }) {
  const [available, setAvailable] = useState<boolean | undefined>(undefined)
  const [memberAvailable, setMemberAvailable] = useState<boolean | undefined>(undefined)
  const [isOn, setIsOn] = useState(false)
  const [reading, setReading] = useState('')
  const [count, setCount] = useState(0)
  const [rate, setRate] = useState<number | undefined>(undefined)
  const [gapMs, setGapMs] = useState<number | undefined>(undefined)
  const [error, setError] = useState('')

  useEffect(() => {
    isAvailableAsync(sensor).then(setAvailable)
    sensors[sensor].isAvailableAsync().then(setMemberAvailable)
  }, [sensor])

  useEffect(() => {
    if (!isOn) return
    setCount(0)
    setRate(undefined)
    setGapMs(undefined)
    let first: number | undefined
    let readings = 0
    const onReading = (text: string, timestamp: number) => {
      readings += 1
      first ??= timestamp
      setReading(text)
      setCount(readings)
      if (timestamp > first) {
        setRate((readings - 1) / (timestamp - first))
        setGapMs(((timestamp - first) * 1000) / (readings - 1))
      }
    }
    const onError = (e: Error) => {
      setError(`Failed: ${isSensorError(e) ? `[${e.code}] ` : ''}${e.message}`)
      setIsOn(false)
    }
    try {
      const options = intervalMs === undefined ? { onError } : { intervalMs, onError }
      const unsubscribe: Unsubscribe =
        sensor === 'barometer'
          ? sensors.barometer.addListener(
              (r) => onReading(`${r.pressure.toFixed(1)} hPa, altitude ${n(r.relativeAltitude)} m`, r.timestamp),
              options
            )
          : sensor === 'device-motion'
            ? sensors['device-motion'].addListener((r) => onReading(describeMotion(r), r.timestamp), options)
            : sensors[sensor].addListener((r) => onReading(xyz(r), r.timestamp), options)
      return stopWith === 'remove()' ? () => unsubscribe.remove() : unsubscribe
    } catch (e) {
      onError(e as Error)
      return undefined
    }
  }, [sensor, isOn, intervalMs, stopWith])

  const status =
    error !== ''
      ? error
      : available === undefined
        ? 'Checking…'
        : !available
          ? 'Unavailable on this device (Start should fail with [unavailable])'
          : !isOn
            ? count === 0 ? 'Available. Off.' : `Off. ${count} readings.`
            : count === 0
              ? 'Waiting for the first reading…'
              : `On. ${count} readings${rate === undefined || gapMs === undefined ? '' : ` (${rate.toFixed(1)} per second, mean gap ${gapMs.toFixed(0)} ms)`}.`

  const toggle = useMemo(
    () => () => {
      setError('')
      setIsOn((on) => !on)
    },
    []
  )

  return (
    <>
      <Section title={titles[sensor]} />
      <Body>{`isAvailableAsync('${sensor}'): ${String(available)}, ${sensor}.isAvailableAsync(): ${String(memberAvailable)}`}</Body>
      <Body>{status}</Body>
      {reading !== '' ? <Body>{reading}</Body> : null}
      {available !== undefined ? <Button label={isOn ? `Stop ${sensor}` : `Start ${sensor}`} onPress={toggle} /> : null}
    </>
  )
}

function SensorsScreen() {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const [intervalMs, setIntervalMs] = useState<Interval>(intervals[0])
  const [stopWith, setStopWith] = useState<StopWith>('unsubscribe()')
  const [permission, setPermission] = useState('Not checked yet.')
  const [failure, setFailure] = useState('')

  const nextInterval = useMemo(
    () => () =>
      setIntervalMs((current) => intervals[(intervals.indexOf(current) + 1) % intervals.length]),
    []
  )
  const nextStopWith = useMemo(
    () => () => setStopWith((current) => (current === 'unsubscribe()' ? 'remove()' : 'unsubscribe()')),
    []
  )
  const checkPermission = useMemo(
    () => () => {
      getPermissionsAsync().then(
        (p) => setPermission(describePermission('Permission: ', p)),
        (e: Error) => setPermission(`Failed: ${e.message}`)
      )
    },
    []
  )
  const requestPermission = useMemo(
    () => () => {
      requestPermissionsAsync().then(
        (p) => setPermission(describePermission('Requested. Permission: ', p)),
        (e: Error) => setPermission(`Failed: ${e.message}`)
      )
    },
    []
  )
  const tryInvalidInterval = useMemo(
    () => () => {
      try {
        const unsubscribe = sensors.gyroscope.addListener(() => {}, { intervalMs: Number.NaN })
        unsubscribe()
        setFailure('Started with an invalid interval?')
      } catch (e) {
        setFailure(isSensorError(e) ? `SensorError [${e.code}]: ${e.message}` : String(e))
      }
    },
    []
  )

  const tryDoubleStop = useMemo(
    () => () => {
      try {
        let readings = 0
        const unsubscribe = sensors.accelerometer.addListener(() => (readings += 1), { intervalMs: 10 })
        unsubscribe()
        unsubscribe.remove()
        unsubscribe()
        setTimeout(() => setFailure(`Stopped three times without throwing; ${readings} readings after the first stop.`), 500)
      } catch (e) {
        setFailure(isSensorError(e) ? `SensorError [${e.code}]: ${e.message}` : String(e))
      }
    },
    []
  )

  return (
    <ScrollView layout={{ flex: 1 }}>
      <ScrollViewContent layout={{ padding: 20, paddingTop: 20 + insets.top, paddingBottom: 20 + insets.bottom, gap: 10 }}>
        <Text fontSize={28} color={colors.label}>Sensors</Text>
        <Text fontSize={15} color={colors.secondary}>
          CoreMotion on iOS, SensorManager on Android. Each sensor runs only while it's on. The iOS simulator has no
          motion sensors; the Android emulator's come from Extended Controls › Virtual sensors.
        </Text>
        <Button
          label={`Interval: ${intervalMs === undefined ? `default (${DEFAULT_INTERVAL_MS})` : intervalMs} ms (tap to change)`}
          onPress={nextInterval}
        />
        <Button label={`Stop with: ${stopWith} (tap to change)`} onPress={nextStopWith} />
        {SENSOR_TYPES.map((sensor) => (
          <SensorRow key={sensor} sensor={sensor} intervalMs={intervalMs} stopWith={stopWith} />
        ))}
        <Section title="Motion & Fitness permission (iOS barometer)" />
        <Body>{permission}</Body>
        <Button label="Check permission" onPress={checkPermission} />
        <Button label="Request permission" onPress={requestPermission} />
        <Section title="Failure" />
        {failure !== '' ? <Body>{failure}</Body> : null}
        <Button label="Start with an invalid interval (fails)" onPress={tryInvalidInterval} />
        <Button label="Stop one accelerometer listener three times" onPress={tryDoubleStop} />
      </ScrollViewContent>
    </ScrollView>
  )
}

export function App() {
  return <SensorsScreen />
}
