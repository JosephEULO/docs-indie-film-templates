// Turns a screenplay file into scenes, in the browser. Supported: Final Draft (.fdx), Fountain (.fountain/.spmd),
// Highland (.highland), Fade In (.fadein), Celtx (.celtx), PDF, Word (.docx), RTF and plain text.
// PDFs are read by their text layout, so a scanned PDF (a picture of pages) has no text to read.
import { unzipSync, strFromU8 } from 'fflate';

const HEADING = /^(?:(\d+[A-Z]?)[\s.]+)?((?:INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\/E|INT|EXT|EST)\.?)[\s.\-–]+(.+?)(?:\s+#?(\d+[A-Z]?)#?)?$/i;
const TRANSITION = /^[A-Z\s]+TO:$|^FADE (IN|OUT)[.:]?$|^CUT TO BLACK\.?$/;
const LINES_PER_PAGE = 55;

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const cleanCharacter = (s) => s.replace(/\(.*?\)/g, '').replace(/\^$/, '').replace(/^@/, '').trim();

/** Splits "INT. ALL-NIGHT DINER - NIGHT" into its parts. */
export function splitHeading(text) {
  const m = HEADING.exec(text.trim());
  if (!m) return null;
  const rest = m[3].trim();
  const dash = rest.split(/\s+[-–—]+\s+/);
  const timeOfDay = dash.length > 1 ? dash.pop().trim() : '';
  return { number: m[1] || m[4] || '', intExt: m[2].replace(/\.$/, '').replace(/\s+/g, '').toUpperCase(), location: dash.join(' - ').trim(), timeOfDay };
}

/** Builds scenes from typed paragraphs: { type: 'heading' | 'character' | 'text', text, number? }. */
export function buildScenes(paragraphs) {
  const scenes = [];
  let cur = null;
  let lines = 0;
  const close = () => { if (cur) { cur.eighths = Math.max(1, Math.round((lines / LINES_PER_PAGE) * 8)); cur.body = cur.bodyLines.join('\n').slice(0, 20000); delete cur.bodyLines; scenes.push(cur); } };
  for (const p of paragraphs) {
    const text = p.text.trim();
    if (!text) continue;
    if (p.type === 'heading') {
      close();
      const h = splitHeading(text) || { number: '', intExt: '', location: text, timeOfDay: '' };
      cur = { number: p.number || h.number || String(scenes.length + 1), heading: text.replace(/^\d+[A-Z]?[\s.]+/, '').replace(/\s+#?\d+[A-Z]?#?$/, '').toUpperCase(),
        intExt: h.intExt, location: h.location.toUpperCase(), timeOfDay: h.timeOfDay.toUpperCase(), characters: [], summary: '', bodyLines: [] };
      lines = 2;
      continue;
    }
    if (!cur) continue; // title page and anything before the first scene
    if (p.type === 'character') {
      const name = cleanCharacter(text).toUpperCase();
      if (name && !cur.characters.includes(name)) cur.characters.push(name);
      cur.bodyLines.push('', name);
      lines += 2;
    } else {
      if (!cur.summary && p.type === 'action') cur.summary = text.slice(0, 200);
      cur.bodyLines.push(text);
      lines += Math.ceil(text.length / 60);
    }
  }
  close();
  return scenes;
}

/** Plain screenplay text (Fountain, PDF text, Word text, TXT): headings and character cues found by shape. */
export function classifyText(text) {
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const line = raw[i].replace(/\t/g, ' ').trim();
    if (!line || /^\d+\.?$/.test(line) || /^\(?MORE\)?$/.test(line) || /^\(CONT['’]D\)$/.test(line)) { out.push({ type: 'blank', text: '' }); continue; }
    const forced = line.startsWith('.') && !line.startsWith('..') && line.length > 2;
    if (forced || splitHeading(line)) { out.push({ type: 'heading', text: forced ? line.slice(1) : line }); continue; }
    if (TRANSITION.test(line)) { out.push({ type: 'text', text: line }); continue; }
    const next = (raw[i + 1] || '').trim();
    const isCue = (line.startsWith('@') || (line === line.toUpperCase() && /[A-Z]/.test(line) && line.length <= 40 && !/[.!?]$/.test(line.replace(/\(.*?\)/g, '').trim())))
      && next !== '' && !splitHeading(next);
    if (isCue) { out.push({ type: 'character', text: line }); continue; }
    const prev = out[out.length - 1];
    out.push({ type: prev && (prev.type === 'character' || prev.type === 'dialogue') ? 'dialogue' : 'action', text: line });
  }
  return out;
}

/** Fountain: strips the title page, notes and boneyard, then reads it as screenplay text. */
export function parseFountain(text) {
  let t = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\[\[[\s\S]*?\]\]/g, '');
  if (/^[A-Za-z ]+:/.test(t.trimStart())) { const i = t.search(/\n\s*\n/); if (i > 0) t = t.slice(i); }
  return buildScenes(classifyText(t));
}

export function parseFdx(xml) {
  const paras = [];
  for (const m of xml.matchAll(/<Paragraph\b([^>]*)>([\s\S]*?)<\/Paragraph>/g)) {
    const type = /Type="([^"]*)"/.exec(m[1])?.[1] || '';
    const number = /Number="([^"]*)"/.exec(m[1])?.[1] || '';
    const text = decode([...m[2].matchAll(/<Text\b[^>]*>([\s\S]*?)<\/Text>/g)].map((t) => t[1]).join(''));
    paras.push({ type: type === 'Scene Heading' ? 'heading' : type === 'Character' ? 'character' : type === 'Action' ? 'action' : 'text', text, number });
  }
  return buildScenes(paras);
}

function parseFadeIn(xml) {
  const paras = [];
  for (const m of xml.matchAll(/<para\b[^>]*>([\s\S]*?)<\/para>/g)) {
    const style = /basestyle="([^"]*)"/.exec(m[1])?.[1] || /<style\b[^>]*base="([^"]*)"/.exec(m[1])?.[1] || '';
    const text = decode([...m[1].matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map((t) => t[1]).join(''));
    paras.push({ type: /scene heading/i.test(style) ? 'heading' : /character/i.test(style) ? 'character' : /action/i.test(style) ? 'action' : 'text', text });
  }
  return paras.some((p) => p.type === 'heading') ? buildScenes(paras) : buildScenes(classifyText(paras.map((p) => p.text).join('\n')));
}

function parseCeltxHtml(html) {
  const paras = [];
  for (const m of html.matchAll(/<p\b[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/p>/g)) {
    const text = decode(m[2].replace(/<[^>]+>/g, ''));
    paras.push({ type: /sceneheading/.test(m[1]) ? 'heading' : /character/.test(m[1]) ? 'character' : /action/.test(m[1]) ? 'action' : 'text', text });
  }
  return buildScenes(paras);
}

const docxText = (xml) => decode(xml.replace(/<w:tab\/>/g, ' ').replace(/<\/w:p>/g, '\n').replace(/<w:br\/>/g, '\n').replace(/<[^>]+>/g, ''));

const CP1252 = { 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x96: '–', 0x97: '—', 0x85: '…' };
function dropGroups(rtf, words) {
  let out = '', i = 0;
  while (i < rtf.length) {
    const m = rtf[i] === '{' && new RegExp(`^\\{\\\\(\\*\\\\)?(${words})\\b`).exec(rtf.slice(i, i + 30));
    if (m) { let depth = 0; do { if (rtf[i] === '{') depth++; else if (rtf[i] === '}') depth--; i++; } while (depth > 0 && i < rtf.length); continue; }
    out += rtf[i++];
  }
  return out;
}

export function rtfToText(rtf) {
  // In RTF a raw line break means nothing (a backslash before one is a paragraph), and \pard only resets the
  // paragraph's formatting, so only \par, \line and a backslash-newline start a new line.
  return dropGroups(rtf, 'fonttbl|colortbl|stylesheet|info|listtable|listoverridetable|generator').replace(/\\\r?\n/g, '\\par ').replace(/\r?\n/g, '').replace(/\\par\b/g, '\n').replace(/\\line\b/g, '\n').replace(/\\'([0-9a-f]{2})/gi, (_, h) => CP1252[parseInt(h, 16)] || String.fromCharCode(parseInt(h, 16)))
    .replace(/\{\\\*[^{}]*\}/g, '').replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '');
}

async function pdfText(bytes) {
  const pdfjs = await import('pdfjs-dist/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    const rows = new Map();
    for (const it of content.items) {
      const y = Math.round(it.transform[5]);
      const key = [...rows.keys()].find((k) => Math.abs(k - y) <= 2) ?? y;
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push({ x: it.transform[4], s: it.str });
    }
    pages.push([...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, r]) => r.sort((a, b) => a.x - b.x).map((p) => p.s).join(' ').replace(/\s+/g, ' ')).join('\n'));
  }
  return { text: pages.join('\n\n'), pageCount: doc.numPages };
}

/** Reads a File and returns { format, scenes, pageCount, warnings }. */
export async function parseScriptFile(file) {
  const name = file.name.toLowerCase();
  const ext = name.split('.').pop();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = () => new TextDecoder().decode(bytes);
  const warnings = [];
  let scenes = [], format = ext, pageCount = null;
  if (ext === 'fdx') scenes = parseFdx(text());
  else if (ext === 'fountain' || ext === 'spmd' || ext === 'txt' || ext === 'md') { scenes = parseFountain(text()); format = ext === 'txt' ? 'txt' : 'fountain'; }
  else if (ext === 'highland') {
    const files = unzipSync(bytes);
    const key = Object.keys(files).find((k) => /\.(fountain|md|txt)$/i.test(k) || /text\.md$/i.test(k));
    if (!key) throw new Error('That Highland file has no screenplay text inside.');
    scenes = parseFountain(strFromU8(files[key]));
  } else if (ext === 'fadein') {
    const files = unzipSync(bytes);
    const key = Object.keys(files).find((k) => /document\.xml$/i.test(k));
    if (!key) throw new Error('That Fade In file has no screenplay inside.');
    scenes = parseFadeIn(strFromU8(files[key]));
  } else if (ext === 'celtx') {
    const files = unzipSync(bytes);
    const key = Object.keys(files).find((k) => /script.*\.html?$/i.test(k)) || Object.keys(files).find((k) => /\.html?$/i.test(k));
    if (!key) throw new Error('That Celtx file has no screenplay inside. Export it from Celtx as PDF or FDX and upload that.');
    scenes = parseCeltxHtml(strFromU8(files[key]));
  } else if (ext === 'docx') {
    const files = unzipSync(bytes);
    if (!files['word/document.xml']) throw new Error('That Word file could not be read.');
    scenes = buildScenes(classifyText(docxText(strFromU8(files['word/document.xml']))));
    warnings.push('Word files don\'t mark scene headings, so headings were found by their shape. Check the scene list.');
  } else if (ext === 'rtf') {
    scenes = buildScenes(classifyText(rtfToText(text())));
    warnings.push('RTF files don\'t mark scene headings, so headings were found by their shape. Check the scene list.');
  } else if (ext === 'pdf') {
    const r = await pdfText(bytes);
    pageCount = r.pageCount;
    if (r.text.replace(/\s/g, '').length < 50) throw new Error('This PDF has no text to read. It may be a scan. Export the script from your writing app as a PDF, or upload the FDX or Fountain file.');
    scenes = buildScenes(classifyText(r.text));
    warnings.push('PDFs are read by their layout. Check scene numbers and character names.');
  } else {
    throw new Error('That file type isn\'t supported. Use FDX, Fountain, Highland, Fade In, Celtx, PDF, Word, RTF or TXT.');
  }
  return { format, scenes, pageCount, warnings };
}
