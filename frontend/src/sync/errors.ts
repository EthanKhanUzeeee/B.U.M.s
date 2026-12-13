/** The user must sign in (again) before sync can continue. */
export class AuthRequiredError extends Error {
  constructor(message = 'Sign in to Google to sync.') {
    super(message)
    this.name = 'AuthRequiredError'
  }
}

/** The request never reached Google (offline, DNS, blocked script). */
export class NetworkError extends Error {
  constructor(message = 'You are offline.') {
    super(message)
    this.name = 'NetworkError'
  }
}

/** Google answered with a non-2xx status. */
export class GoogleApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'GoogleApiError'
    this.status = status
  }
}
