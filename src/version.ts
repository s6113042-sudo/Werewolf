/** Semver stored in app.json (`expo.version`) and package.json. Semver cannot keep leading zeros. */
export const APP_VERSION_SEMVER = '0.1.19';

/**
 * Display version shown in the app UI.
 * Format: V{status}.{major}.{seq} — V0 means test/beta, the middle number
 * is for major updates only, and the last segment increases by 1 on every
 * update. The sequence is normally 3 digits and may grow to 4 digits max
 * (V0.1.999 → V0.1.1000). Mapping: V0.1.000 → 0.1.0, V0.1.001 → 0.1.1,
 * V0.1.1000 → 0.1.1000.
 */
export const APP_VERSION_DISPLAY = 'V0.1.019';
