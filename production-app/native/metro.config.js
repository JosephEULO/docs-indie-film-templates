// The rules both versions of the app share (which screens sit on which page, the business steps, script parsing) stay in
// ../web/src and are imported from there, so there is one copy. Metro has to be told it may read outside this folder.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const preview = process.env.EXPO_PUBLIC_PREVIEW === '1';
const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, '../web/src'), ...(preview ? [path.resolve(__dirname, '../preview')] : [])];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
if (preview) {
  config.resolver.resolveRequest = (ctx, name, platform) => (name === './src/boot' ? { type: 'sourceFile', filePath: path.resolve(__dirname, 'preview/boot.js') } : ctx.resolveRequest(ctx, name, platform));
}
module.exports = config;
