// Builds the single-file preview (preview/ifc-production-preview.html): the real app's screens bundled with the
// preview shim and the recorded sample production. Run from the app folder: node preview/build.mjs
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

mkdirSync('test/.build/preview', { recursive: true });
await build({
  entryPoints: ['preview/preview-entry.jsx'], bundle: true, format: 'iife', minify: true, outdir: 'test/.build/preview',
  jsx: 'automatic', loader: { '.js': 'jsx', '.css': 'css' }, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'warning',
});
const js = readFileSync('test/.build/preview/preview-entry.js', 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<script/gi, '\\x3Cscript');
const css = readFileSync('test/.build/preview/preview-entry.css', 'utf8');
const bar = '.preview-bar{background:var(--gold);color:var(--gold-ink);font-size:12.5px;font-weight:600}.preview-bar .wrap{padding-block:7px;display:flex;gap:6px 14px;flex-wrap:wrap;align-items:center}@media print{.preview-bar{display:none}}';
writeFileSync('preview/ifc-production-preview.html', `<!doctype html>
<title>IFC Production Preview</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600;700&display=swap">
<style>
${css}
${bar}
</style>
<div class="preview-bar"><div class="wrap"><span>Preview of the real app with an invented production. Click through anything; it all resets when you reload.</span></div></div>
<div id="root"></div>
<script>
${js}
</script>
`);
console.log('preview built', Math.round((js.length + css.length) / 1024), 'KB');
