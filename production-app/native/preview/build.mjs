// Makes one self-contained page (production-app/preview/ifc-native-preview.html) out of the app's web export with the invented
// production inside. Run from this folder: node preview/build.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const out = '.expo/preview';
rmSync(out, { recursive: true, force: true });
execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', out], { stdio: 'inherit', env: { ...process.env, EXPO_PUBLIC_PREVIEW: '1', EXPO_NO_TELEMETRY: '1', CI: '1' } });
const files = readdirSync(out, { recursive: true }).map(String);
let html = readFileSync(join(out, 'index.html'), 'utf8');
let js = files.filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(out, f), 'utf8')); if (js.length !== 1) throw new Error(`Expected one script, found ${js.length}`);
js = js[0];
for (const f of files.filter((x) => /\.(ttf|png)$/.test(x))) js = js.split(`/${f}`).join(`data:${f.endsWith('ttf') ? 'font/ttf' : 'image/png'};base64,${readFileSync(join(out, f)).toString('base64')}`);
html = html.replace(/<script src="[^"]+" defer><\/script>/, '').replace(/<link rel="icon"[^>]*>/, '').replace(/width=device-width,/, 'width=device-width, viewport-fit=cover,')
  .replace('</body>', () => `<script>${js.replace(/<\/script/gi, '<\\/script').replace(/<script/gi, '\\x3Cscript').replace(/<!--/g, '\\x3C!--')}</script></body>`);
if (!html.includes('Static Bloom')) throw new Error('The sample production is missing');
writeFileSync('../preview/ifc-native-preview.html', html);
console.log('native preview built', Math.round(html.length / 1024), 'KB');
