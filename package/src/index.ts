import { Sensors as NativeSensors } from './Sensors.nitro'
import { SensorError, toSensorError } from './SensorError'
import type { AxisReading } from './types/AxisReading'
import type { BarometerReading } from './types/BarometerReading'
import type { DeviceMotionReading } from './types/DeviceMotionReading'
import type { ListenerSubscription } from './types/ListenerSubscription'
import type { MotionPermission } from './types/MotionPermission'
import type { PermissionResponse } from './types/PermissionResponse'
import type { SensorType } from './types/SensorType'

export { SensorError, isSensorError, type SensorErrorCode } from './SensorError'
export type { AxisReading } from './types/AxisReading'
export type { BarometerReading } from './types/BarometerReading'
export type { DeviceMotionReading } from './types/DeviceMotionReading'
export type { PermissionResponse, PermissionStatus } from './types/PermissionResponse'
export type { Rotation } from './types/Rotation'
export type { SensorType } from './types/SensorType'
export type { Vector3 } from './types/Vector3'

/** The update interval when `addListener` isn't given one, in milliseconds. */
export const DEFAULT_INTERVAL_MS = 100

/** Every sensor this package reads. */
export const SENSOR_TYPES: readonly SensorType[] = [
  'accelerometer',
  'gyroscope',
  'magnetometer',
  'barometer',
  'device-motion',
]

/**
 * Stops one listener. Call it, or call its `remove()` (the Expo shape).
 * Calling it more than once does nothing.
 */
export interface Unsubscribe {
  (): void
  remove(): void
}

/** Options for `addListener`. */
export interface ListenerOptions {
  /**
   * The shortest time between readings, in milliseconds: 100 by default,
   * and at least 10. The iOS barometer reports about once a second
   * regardless.
   */
  intervalMs?: number
  /**
   * Called once if the sensor stops after it started (for example the iOS
   * barometer's permission is denied while it runs). The listener is then
   * removed.
   */
  onError?: (error: SensorError) => void
}

/** One sensor. */
export interface Sensor<Reading> {
  readonly type: SensorType
  /** Whether the device has the sensor. Never throws: an error reads as `false`. */
  isAvailableAsync(): Promise<boolean>
  /**
   * Starts the sensor for this listener. Each listener has its own interval.
   * The sensor stops when its last listener is removed.
   *
   * @throws {SensorError} when the sensor can't start: `unavailable`,
   *   `invalid-interval`, and on the iOS barometer `permission-denied` or
   *   `missing-usage-description`.
   */
  addListener(listener: (reading: Reading) => void, options?: ListenerOptions): Unsubscribe
}

type Add<Reading> = (
  native: NativeSensors,
  intervalMs: number,
  onReading: (reading: Reading) => void,
  onError: (message: string) => void
) => ListenerSubscription

let native: NativeSensors | undefined
const getNative = (): NativeSensors => (native ??= new NativeSensors())

/** Whether the device has the sensor. Never throws: an error reads as `false`. */
export async function isAvailableAsync(sensor: SensorType): Promise<boolean> {
  try {
    return getNative().isAvailable(sensor)
  } catch {
    return false
  }
}

const toResponse = ({ status, canAskAgain }: MotionPermission): PermissionResponse => ({
  status,
  granted: status === 'granted',
  canAskAgain,
  expires: 'never',
})

/**
 * The Motion & Fitness permission, which only the iOS barometer needs. The
 * other sensors need none, and Android and macOS need none: it's always
 * granted there. Without `NSMotionUsageDescription` in Info.plist it reads as denied.
 */
export async function getPermissionsAsync(): Promise<PermissionResponse> {
  try {
    return toResponse(await getNative().getPermissions())
  } catch (error) {
    throw toSensorError(error, undefined)
  }
}

/** Shows iOS's Motion & Fitness prompt when it hasn't been answered yet, then resolves with the result. */
export async function requestPermissionsAsync(): Promise<PermissionResponse> {
  try {
    return toResponse(await getNative().requestPermissions())
  } catch (error) {
    throw toSensorError(error, undefined)
  }
}

function makeSensor<Reading>(type: SensorType, add: Add<Reading>): Sensor<Reading> {
  return {
    type,
    isAvailableAsync: () => isAvailableAsync(type),
    addListener(listener, options = {}) {
      const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS
      if (typeof intervalMs !== 'number' || !Number.isFinite(intervalMs)) {
        throw new SensorError('invalid-interval', type, 'The update interval must be a number of milliseconds.')
      }
      let subscription: ListenerSubscription | undefined
      let isRemoved = false
      const remove = () => {
        if (isRemoved) return
        isRemoved = true
        subscription?.remove()
        subscription = undefined
      }
      try {
        subscription = add(
          getNative(),
          intervalMs,
          (reading) => {
            if (!isRemoved) listener(reading)
          },
          (message) => {
            if (isRemoved) return
            remove()
            options.onError?.(toSensorError(message, type))
          }
        )
      } catch (error) {
        isRemoved = true
        throw toSensorError(error, type)
      }
      // The native side may have failed before `add` returned.
      if (isRemoved) subscription.remove()
      const unsubscribe = (() => remove()) as Unsubscribe
      unsubscribe.remove = remove
      return unsubscribe
    },
  }
}

/** Acceleration in g, gravity included. Lying face up, z ≈ -1 on both platforms. */
export const Accelerometer: Sensor<AxisReading> = makeSensor('accelerometer', (n, i, r, e) =>
  n.addAccelerometerListener(i, r, e)
)

/** Rotation rate in radians per second. */
export const Gyroscope: Sensor<AxisReading> = makeSensor('gyroscope', (n, i, r, e) =>
  n.addGyroscopeListener(i, r, e)
)

/** The calibrated magnetic field in microteslas. */
export const Magnetometer: Sensor<AxisReading> = makeSensor('magnetometer', (n, i, r, e) =>
  n.addMagnetometerListener(i, r, e)
)

/**
 * Air pressure in hPa and the altitude change since the listener started.
 * On iOS it needs the Motion & Fitness permission: the first listener
 * prompts when it hasn't been answered.
 */
export const Barometer: Sensor<BarometerReading> = makeSensor('barometer', (n, i, r, e) =>
  n.addBarometerListener(i, r, e)
)

/** Attitude, rotation rate, gravity and user acceleration, fused by the system. */
export const DeviceMotion: Sensor<DeviceMotionReading> = makeSensor('device-motion', (n, i, r, e) =>
  n.addDeviceMotionListener(i, r, e)
)

/** Each sensor by its {@link SensorType}. */
export const sensors: {
  readonly accelerometer: Sensor<AxisReading>
  readonly gyroscope: Sensor<AxisReading>
  readonly magnetometer: Sensor<AxisReading>
  readonly barometer: Sensor<BarometerReading>
  readonly 'device-motion': Sensor<DeviceMotionReading>
} = {
  accelerometer: Accelerometer,
  gyroscope: Gyroscope,
  magnetometer: Magnetometer,
  barometer: Barometer,
  'device-motion': DeviceMotion,
}
