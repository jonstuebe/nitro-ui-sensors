# Changelog

## 0.1.0 — initial release

- Accelerometer, gyroscope, magnetometer, barometer and device motion on iOS (CoreMotion) and Android (`SensorManager`).
- `Sensor.addListener(listener, { intervalMs, onError })` with a per-listener interval, returning a callable unsubscribe function that also has `remove()`.
- `isAvailableAsync`, `getPermissionsAsync` and `requestPermissionsAsync` (the iOS barometer's Motion & Fitness permission), returning an Expo-shaped `PermissionResponse`.
- Typed `SensorError` with a `code`: `unavailable`, `invalid-interval`, `permission-denied`, `missing-usage-description`, `failed`.
- Android readings negated where needed to match iOS axes; Android pauses sensors in the background.
