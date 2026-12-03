/** Semver stored in app.json (`expo.version`) and package.json. Semver cannot keep leading zeros. */
export const APP_VERSION_SEMVER = '0.1.12';

/**
 * Display version shown in the app UI.
 * Format: V{status}.{major}.{seq} — V0 means test/beta, the middle number
 * is for major updates only, and the last 3-digit number increases by 1
 * on every update. Mapping: V0.1.000 → 0.1.0, V0.1.001 → 0.1.1.
 */
export const APP_VERSION_DISPLAY = 'V0.1.012';
