// The rules both versions of the app share (which screens sit on which page, the business steps, script parsing) stay in
// ../web/src and are imported from there, so there is one copy. The pay maths is the server's own, in ../worker/src/pay.js. Metro has to be told it may read outside this folder.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const preview = process.env.EXPO_PUBLIC_PREVIEW === '1';
const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, '../web/src'), path.resolve(__dirname, '../worker/src'), ...(preview ? [path.resolve(__dirname, '../preview')] : [])];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
// Two files are swapped for this app's own: the preview's start, and the PDF reader, which has one half for browsers and one for phones.
// (The one-file preview can't load the reader later, so it answers like a phone does.)
const swap = (name, platform) => (name === './pdfText.js' ? `src/lib/pdfText${platform === 'web' && !preview ? '.web' : ''}.js` : preview && name === './src/boot' ? 'preview/boot.js' : null);
config.resolver.resolveRequest = (ctx, name, platform) => { const to = swap(name, platform); return to ? { type: 'sourceFile', filePath: path.resolve(__dirname, to) } : ctx.resolveRequest(ctx, name, platform); };
module.exports = config;
