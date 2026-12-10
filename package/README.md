# nitro-ui-sensors

Motion sensors for NitroUI apps on iOS, Android and macOS: accelerometer, gyroscope, magnetometer, barometer and device motion.

CoreMotion on iOS, `SensorManager` on Android, behind one plain TypeScript API: listeners that return an unsubscribe function, Promises for availability and permissions, and a typed `SensorError`.

## Platforms

| Platform | Minimum | Backed by |
|---|---|---|
| iOS | 16.0 | `CMMotionManager`, `CMAltimeter` |
| Android | API 26 (8.0) | `SensorManager` |
| macOS | 13.0 | None. Every sensor reports unavailable and permissions report `granted`, as on Android. |

Requires NitroUI 0.3 (`nitro-ui-renderer` 0.3.0 or later) and `nitro-core` 1.0 alpha.

## Install

```sh
bun add nitro-ui-sensors
# or
npm install nitro-ui-sensors
```

Then link the native code and rebuild the app:

```sh
bun run nitro-ui prepare
bun run nitro-ui ios      # or: bun run nitro-ui android
```

`nitro-ui prepare` links every dependency whose `nitro.json` declares `"environment": "bare"`, so there's nothing to add to `app.json`.

## Native setup

### iOS

Only the barometer needs setup. `CMAltimeter` is gated by the **Motion & Fitness** permission, and iOS terminates an app that touches it without a usage description. Add this to `ios/<App>/Info.plist`:

```xml
<key>NSMotionUsageDescription</key>
<string>Read air pressure from the barometer.</string>
```

Without the key the package doesn't crash: `getPermissionsAsync()` reports `denied` and `Barometer.addListener` throws a `SensorError` with code `missing-usage-description`. The accelerometer, gyroscope, magnetometer and device motion need no key and no permission.

No entitlements, capabilities or app/scene delegate changes are needed.

### Android

Nothing. None of these sensors needs a runtime permission, and the package adds no manifest entries.

Two optional manifest entries you may want:

```xml
<!-- Only if you read faster than 200 Hz (an interval under 5 ms). The package
     clamps intervals to 10 ms, so it doesn't need this. -->
<uses-permission android:name="android.permission.HIGH_SAMPLING_RATE_SENSORS" />

<!-- Only if the app can't work without a sensor and Google Play should hide it
     from devices that lack one. -->
<uses-feature android:name="android.hardware.sensor.barometer" android:required="true" />
```

## Usage

```ts
import { Accelerometer, Barometer, isSensorError, requestPermissionsAsync } from 'nitro-ui-sensors'

if (await Accelerometer.isAvailableAsync()) {
  const unsubscribe = Accelerometer.addListener(
    ({ x, y, z, timestamp }) => console.log(x, y, z, timestamp),
    { intervalMs: 100 }
  )
  // later
  unsubscribe()
}

// The iOS barometer needs Motion & Fitness. Ask first, or let the first
// listener prompt.
const { granted } = await requestPermissionsAsync()
if (granted) {
  try {
    const stop = Barometer.addListener(
      ({ pressure, relativeAltitude }) => console.log(`${pressure} hPa, ${relativeAltitude} m`),
      { onError: (error) => console.warn(error.code, error.message) }
    )
  } catch (error) {
    if (isSensorError(error, 'unavailable')) console.log('No barometer on this device')
    else throw error
  }
}
```

In a React component, return the unsubscribe function from an effect:

```tsx
useEffect(() => {
  try {
    return Gyroscope.addListener(setReading, { intervalMs: 50 })
  } catch (error) {
    setError(error as SensorError)
  }
}, [])
```

The [example app](https://github.com/jonstuebe/nitro-ui-sensors/blob/main/example/src/App.tsx) exercises the whole API on one screen.

## API

### Sensors

```ts
const Accelerometer: Sensor<AxisReading>        // acceleration in g, gravity included
const Gyroscope: Sensor<AxisReading>            // rotation rate in rad/s
const Magnetometer: Sensor<AxisReading>         // calibrated magnetic field in µT
const Barometer: Sensor<BarometerReading>       // pressure in hPa + relative altitude in m
const DeviceMotion: Sensor<DeviceMotionReading> // fused attitude, rotation rate, gravity, user acceleration

const sensors: { accelerometer, gyroscope, magnetometer, barometer, 'device-motion' } // the same, by SensorType
const SENSOR_TYPES: readonly SensorType[]
const DEFAULT_INTERVAL_MS = 100
```

Each `Sensor<Reading>` has:

| Member | Description |
|---|---|
| `type: SensorType` | `'accelerometer' \| 'gyroscope' \| 'magnetometer' \| 'barometer' \| 'device-motion'` |
| `isAvailableAsync(): Promise<boolean>` | Whether the device has the sensor. Never rejects. |
| `addListener(listener, options?): Unsubscribe` | Starts the sensor for this listener. Throws `SensorError` when it can't start. |

`ListenerOptions`:

| Option | Default | Description |
|---|---|---|
| `intervalMs` | `100` | Shortest time between readings, in ms. Clamped to at least 10. Each listener has its own interval. |
| `onError` | none | Called once if the sensor stops after it started; the listener is then removed. |

`Unsubscribe` is a function that removes the listener. It also has a `remove()` method, so code written for Expo's `subscription.remove()` works. Calling it twice does nothing. The sensor stops when its last listener is removed.

### Functions

| Function | Description |
|---|---|
| `isAvailableAsync(sensor: SensorType): Promise<boolean>` | Whether the device has the sensor. Never rejects. |
| `getPermissionsAsync(): Promise<PermissionResponse>` | The Motion & Fitness permission (iOS barometer only). Always granted on Android. |
| `requestPermissionsAsync(): Promise<PermissionResponse>` | Shows the iOS Motion & Fitness prompt if it hasn't been answered, then resolves. |
| `isSensorError(error, code?): error is SensorError` | Type guard, optionally for one code. |

### Types

```ts
interface AxisReading { x: number; y: number; z: number; timestamp: number }

interface BarometerReading {
  pressure: number          // hPa
  relativeAltitude: number  // metres since the listener started
  timestamp: number
}

interface Vector3 { x: number; y: number; z: number }
interface Rotation { alpha: number; beta: number; gamma: number } // about z, x, y (W3C DeviceOrientation)

interface DeviceMotionReading {
  acceleration: Vector3                 // m/s², gravity removed
  gravity: Vector3                      // m/s², about (0, 0, -9.81) face up
  accelerationIncludingGravity: Vector3 // m/s²
  rotation: Rotation                    // attitude, radians
  rotationRate: Rotation                // degrees per second
  timestamp: number
}

interface PermissionResponse {
  status: 'granted' | 'denied' | 'undetermined'
  granted: boolean
  canAskAgain: boolean
  expires: 'never'
}

class SensorError extends Error {
  code: 'unavailable' | 'invalid-interval' | 'permission-denied' | 'missing-usage-description' | 'failed'
  sensor: SensorType | undefined
}
```

Axes are the device's: x to the right, y up, z out of the screen. `timestamp` is seconds since the device booted, from the sensor's own clock, on both platforms.

## Platform differences and known limitations

- **Simulators and emulators.** The iOS simulator has no motion sensors: every `isAvailableAsync` resolves `false` and `addListener` throws `unavailable`. The Android emulator's sensors are driven from Extended Controls › Virtual sensors.
- **Axis signs match.** Android readings are negated where needed so both platforms agree: lying face up, the accelerometer reads z ≈ -1 g and device-motion gravity ≈ (0, 0, -9.81).
- **iOS barometer rate.** `CMAltimeter` has no interval; it reports about once a second. Longer intervals thin that further, shorter ones have no effect.
- **iOS barometer permission.** The first barometer listener prompts for Motion & Fitness when it hasn't been answered. On iOS 17.4 and later the altimeter alone doesn't prompt, so the package briefly records the accelerometer to trigger it (the same workaround `expo-sensors` uses). A denial makes `addListener` throw `permission-denied`, or calls `onError` if it happens while running. A device without a barometer throws `unavailable` and never prompts.
- **Android relative altitude** is computed from pressure against the listener's first reading (standard atmosphere), so it drifts with the weather; iOS's comes from `CMAltimeter`.
- **Android device motion** is fused in the package from the rotation-vector, gravity, linear-acceleration and gyroscope sensors; `isAvailableAsync('device-motion')` is `false` if any is missing.
- **Magnetometer on iOS** reads the calibrated field from a device-motion feed, so it needs device motion too.
- **Background.** Android unregisters the sensors while no activity is started and resumes on return (as `expo-sensors` does). On iOS a suspended app gets no readings; they resume when it returns. Either way, expect a gap in `timestamp` after the app was in the background.
- **Interval is a hint.** Android's sampling period is only a hint to the hardware; the package delivers the first reading at or after each due time, so the rate tracks the interval even when the hardware runs faster. Very short intervals are bounded by the hardware.
- **Not included:** pedometer and light sensor (both in `expo-sensors`).

## Expo equivalent

This package is modelled on [`expo-sensors`](https://docs.expo.dev/versions/latest/sdk/sensors/) and keeps its names where they fit: `Accelerometer`, `Gyroscope`, `Magnetometer`, `Barometer`, `DeviceMotion`, `addListener`, `isAvailableAsync`, `getPermissionsAsync`, `requestPermissionsAsync` and the `PermissionResponse` shape. The differences: the interval is per listener (`addListener(fn, { intervalMs })`) instead of a global `setUpdateInterval`, `addListener` returns a callable unsubscribe function (which also has `remove()`), failures are typed `SensorError`s, and `DeviceMotion.rotationRate` is in degrees per second on both platforms.

## License

MIT © 2026 Jon Stuebe
