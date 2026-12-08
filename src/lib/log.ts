/**
 * Logs a problem the app has already handled (the screen shows a message or carries on).
 * Only in development, and with console.info: console.warn would pop up a yellow
 * warning box over the app for something that isn't a bug.
 */
export function logHandled(message: string, error?: unknown): void {
  if (__DEV__) console.info(`[dawri] ${message}`, error ?? '');
}
