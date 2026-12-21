// Metro config — wrapped with Sentry's Expo config so release bundles
// get a Debug ID and matching source map (readable stack traces in
// Sentry). With no DSN configured this is a no-op for reporting — the
// wrapper only affects bundling metadata. See docs/sentry-setup.md.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

const config = getSentryExpoConfig(__dirname);

module.exports = config;
