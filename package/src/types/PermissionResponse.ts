/** Whether the app may use a permission-gated feature. */
export type PermissionStatus = 'granted' | 'denied' | 'undetermined'

/** A permission's state, shaped like Expo's `PermissionResponse`. */
export interface PermissionResponse {
  status: PermissionStatus
  /** `status === 'granted'`. */
  granted: boolean
  /** False once the system won't show the prompt again. */
  canAskAgain: boolean
  /** The Motion & Fitness permission never expires. */
  expires: 'never'
}
