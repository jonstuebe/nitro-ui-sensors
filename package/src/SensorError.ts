import type { SensorType } from './types/SensorType'

/**
 * Why a sensor couldn't start or stopped.
 *
 * - `unavailable`: the device has no such sensor (the iOS simulator has none).
 * - `invalid-interval`: `intervalMs` isn't a finite number.
 * - `permission-denied`: the iOS barometer's Motion & Fitness permission is
 *   denied or restricted.
 * - `missing-usage-description`: the iOS app's Info.plist has no
 *   `NSMotionUsageDescription`, which the barometer needs.
 * - `failed`: the system reported some other error.
 */
export type SensorErrorCode =
  | 'unavailable'
  | 'invalid-interval'
  | 'permission-denied'
  | 'missing-usage-description'
  | 'failed'

/** Thrown by `addListener` when a sensor can't start, and passed to `onError` when it stops. */
export class SensorError extends Error {
  override readonly name = 'SensorError'
  readonly code: SensorErrorCode
  /** The sensor, or `undefined` for a permission call. */
  readonly sensor: SensorType | undefined

  constructor(code: SensorErrorCode, sensor: SensorType | undefined, message: string) {
    super(message)
    this.code = code
    this.sensor = sensor
  }
}

/** Whether `error` is a {@link SensorError}, optionally with the given code. */
export function isSensorError(error: unknown, code?: SensorErrorCode): error is SensorError {
  return error instanceof SensorError && (code === undefined || error.code === code)
}

/**
 * The native error's own message. Nitro prefixes it with the method
 * (`Sensors.addBarometerListener(...): `) on iOS, and on Android it's the
 * exception's whole description, its class name and stack trace included.
 */
export function nativeMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const firstLine = message.split('\n')[0] ?? message
  return firstLine
    .replace(/^Sensors\.\w+\(\.\.\.\):\s*/, '')
    .replace(/^[\w.$]+(Exception|Error):\s*/, '')
}

/** Turns a native failure message into a typed {@link SensorError}. */
export function toSensorError(error: unknown, sensor: SensorType | undefined): SensorError {
  if (error instanceof SensorError) return error
  const message = nativeMessage(error)
  return new SensorError(codeFor(message), sensor, message)
}

function codeFor(message: string): SensorErrorCode {
  if (message.startsWith('This device has no ')) return 'unavailable'
  if (message.startsWith('The update interval must be')) return 'invalid-interval'
  if (message.includes('NSMotionUsageDescription')) return 'missing-usage-description'
  if (message.startsWith('Motion & Fitness access is denied')) return 'permission-denied'
  return 'failed'
}
