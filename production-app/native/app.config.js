// app.json holds the settings. The click-through preview has to be one file, so only there the screens aren't split up.
module.exports = ({ config }) => (process.env.EXPO_PUBLIC_PREVIEW === '1' ? { ...config, plugins: config.plugins.map((p) => (p === 'expo-router' ? ['expo-router', { asyncRoutes: false }] : p)) } : config);
