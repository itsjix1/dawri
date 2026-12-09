// Runs all database tests: `npm run test:db`. Exits with code 1 if any check fails.
import { registerHooks } from 'node:module';

import { report } from './harness.mjs';

// Node runs TypeScript files directly, but the app imports `./dates` without `.ts`.
registerHooks({
  resolve(specifier, context, nextResolve) {
    let result;
    try {
      result = nextResolve(specifier, context);
    } catch (error) {
      if (!specifier.startsWith('.') || specifier.endsWith('.ts')) throw error;
      result = nextResolve(`${specifier}.ts`, context);
    }
    // The app's .ts files are ES modules (import/export).
    return result.url.endsWith('.ts') ? { ...result, format: 'module-typescript' } : result;
  },
});

await import('./logs.test.mjs');
await import('./bookings.test.mjs');
await import('./applications.test.mjs');
await import('./pricing.test.mjs');
await import('./coverage.test.mjs');
await import('./schedule-parity.test.mjs');
report();
