// The Script Editor's screenplay model: element switching, scene numbers (locked A/B numbers), pages, revisions,
// merging, every exporter (checked for well-formed output) and the importers, including round trips through
// the existing Script & Breakdown reader (scriptParse.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync, strFromU8 } from 'fflate';
import {
  nextType, enterOnEmpty, tabType, autoType, typeOnEnter, numberScenes, insertNumber, compareSceneNumbers, keepOmitted,
  paginate, outline, wrap, LINES_PER_PAGE, characterNames, markRevisions, nextRevisionName, REVISION_NAMES, cleanDoc, mergeDocs,
  toFountain, fromFountain, toFdx, fromFdx, toDocx, toRtf, toHtml, toText, fromText, toCsv, toJson, fromJson, toCeltx, toPrintHtml,
  toBreakdownScenes, fromBreakdownScenes, exportDoc, EXPORTS, importScreenplay, displayText, makeElement,
} from '../web/src/lib/screenplay.js';
import { parseFountain, parseFdx, rtfToText, buildScenes, classifyText, parseScriptFile } from '../web/src/lib/scriptParse.js';

const el = (type, text, extra = {}) => makeElement(type, text, extra);
function sample() {
  return {
    titlePage: { title: 'Static Bloom', credit: 'Written by', author: 'Joseph A. Eulo', source: 'Based on a true story', draftDate: 'Draft 2, December 3, 2026', contact: 'First Frame Films\njoey@example.com' },
    elements: numberScenes([
      el('scene', 'EXT. ROOFTOP - DUSK'),
      el('action', 'Rhea and Cal watch the city lights come on.'),
      el('character', 'RHEA'),
      el('dialogue', "It's beautiful up here & quiet."),
      el('character', 'CAL (V.O.)'),
      el('parenthetical', '(dryly)'),
      el('dialogue', 'You say that every time.'),
      el('transition', 'CUT TO:'),
      el('scene', 'INT. ALL-NIGHT DINER - NIGHT'),
      el('action', 'Rain on the windows. <Neon> buzzes.'),
      el('character', 'COOK'),
      el('dialogue', 'More coffee?'),
      el('character', 'RHEA'),
      el('dialogue', 'The bus leaves at six.'),
      el('scene', 'FLASHBACK - THE BUS STOP'),
      el('character', 'JUNE'),
      el('dialogue', "Nobody's coming."),
    ]),
  };
}
const strip = (els) => els.map((e) => ({ type: e.type, text: displayText(e), ...(e.sceneNumber ? { n: e.sceneNumber } : {}) }));

/** A small XML/HTML well-formedness check: tags balance, no stray < or unescaped & in text. */
function wellFormed(xml, { html = false } = {}) {
  const VOID = new Set(['meta', 'link', 'br', 'hr', 'img', 'input']);
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z][\w:.-]*)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*(\/?)>/g;
  const stack = [];
  let rawText = false;
  for (const m of xml.matchAll(re)) {
    if (!m[2]) continue;
    const name = m[2];
    if (rawText && !(m[1] && name === 'style')) continue;
    if (m[1]) { const top = stack.pop(); assert.equal(top, name, `closing </${name}> but open <${top}>`); rawText = false; }
    else if (m[4] === '/' || (html && VOID.has(name.toLowerCase()))) { /* self-closing */ }
    else { stack.push(name); if (html && name === 'style') rawText = true; }
  }
  assert.deepEqual(stack, [], 'every tag is closed');
  const text = xml.replace(/<style>[\s\S]*?<\/style>/g, '').replace(re, '');
  assert.ok(!/</.test(text), 'no stray < in text');
  assert.ok(!/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(text), 'every & is escaped');
}

test('Enter and Tab follow screenplay conventions', () => {
  assert.equal(nextType('scene'), 'action');
  assert.equal(nextType('character'), 'dialogue');
  assert.equal(nextType('parenthetical'), 'dialogue');
  assert.equal(nextType('dialogue'), 'character');
  assert.equal(nextType('transition'), 'scene');
  assert.equal(enterOnEmpty('dialogue'), 'action');
  assert.equal(enterOnEmpty('action'), 'scene');
  assert.deepEqual(['action', 'character', 'transition', 'scene'].map((t) => tabType(t)), ['character', 'transition', 'scene', 'action']);
  assert.equal(tabType('dialogue'), 'parenthetical');
  assert.equal(tabType('parenthetical'), 'dialogue');
  assert.equal(tabType('character', true), 'action');
  assert.equal(autoType('action', 'INT.'), 'scene');
  assert.equal(autoType('action', 'ext. '), 'scene');
  assert.equal(autoType('dialogue', '('), 'parenthetical');
  assert.equal(autoType('action', 'Into the night'), 'action');
  assert.equal(typeOnEnter('action', 'SMASH CUT TO:'), 'transition');
});

test('scene numbers: automatic, then locked with A/B numbers and OMITTED scenes', () => {
  const els = numberScenes([el('scene', 'A'), el('action', 'x'), el('scene', 'B'), el('scene', 'C')]);
  assert.deepEqual(els.filter((e) => e.type === 'scene').map((e) => e.sceneNumber), ['1', '2', '3']);
  assert.equal(els[1].sceneNumber, undefined);
  // lock at 12, 13: a new scene between them becomes 12A, the next one 12B, one between 12A and 12B 12AA
  const locked = [el('scene', 'TWELVE', { sceneNumber: '12' }), el('scene', 'NEW'), el('scene', 'THIRTEEN', { sceneNumber: '13' })];
  const a = numberScenes(locked, true);
  assert.deepEqual(a.map((e) => e.sceneNumber), ['12', '12A', '13']);
  const b = numberScenes([a[0], a[1], el('scene', 'NEWER'), a[2]], true);
  assert.deepEqual(b.map((e) => e.sceneNumber), ['12', '12A', '12B', '13']);
  const c = numberScenes([b[0], b[1], el('scene', 'BETWEEN'), b[2], b[3]], true);
  assert.deepEqual(c.map((e) => e.sceneNumber), ['12', '12A', '12AA', '12B', '13']);
  assert.equal(numberScenes([el('scene', 'FIRST'), el('scene', 'ONE', { sceneNumber: '1' })], true)[0].sceneNumber, 'A1');
  assert.equal(insertNumber('5', '6', new Set(['5', '6'])), '5A');
  assert.ok(compareSceneNumbers('12A', '12B') < 0 && compareSceneNumbers('12AA', '12B') < 0 && compareSceneNumbers('A1', '1') < 0 && compareSceneNumbers('9', '10') < 0);
  // deleting a locked scene leaves "OMITTED" with its number, before the next scene
  const prev = numberScenes([el('scene', 'ONE'), el('action', 'one'), el('scene', 'TWO'), el('action', 'two'), el('scene', 'THREE')]);
  const next = [prev[0], prev[1], prev[3], prev[4]];
  const kept = keepOmitted(prev, next);
  assert.deepEqual(kept.map((e) => (e.omitted ? `OMITTED ${e.sceneNumber}` : e.text)), ['ONE', 'one', 'two', 'OMITTED 2', 'THREE']);
  assert.equal(displayText(kept[3]), 'OMITTED');
  assert.deepEqual(numberScenes(kept, true).filter((e) => e.type === 'scene').map((e) => e.sceneNumber), ['1', '2', '3']);
});

test('pages: 55 lines a page, eighths per scene, headings kept with what follows', () => {
  assert.deepEqual(wrap('one two three four', 9), ['one two', 'three', 'four']);
  const lots = [el('scene', 'INT. HALL - DAY')];
  for (let i = 0; i < 80; i++) lots.push(el('action', `Line ${i} of the action that fills the page.`));
  lots.push(el('scene', 'EXT. STREET - NIGHT'), el('action', 'Short.'));
  const pages = paginate(lots);
  assert.ok(pages.length >= 3);
  for (const p of pages) assert.ok(p.reduce((n, b) => n + b.before + b.rows.length, 0) <= LINES_PER_PAGE);
  for (const p of pages) assert.notEqual(p[p.length - 1].el.type, 'scene', 'a heading never ends a page');
  const o = outline(lots);
  assert.equal(o.pageCount, pages.length);
  assert.equal(o.scenes.length, 2);
  assert.ok(o.scenes[0].eighths > 16 && o.scenes[1].eighths >= 1);
  assert.equal(o.scenes[1].page, pages.length);
  assert.ok(o.pageStarts.size === pages.length - 1);
  assert.deepEqual(characterNames(sample().elements), ['RHEA', 'CAL', 'COOK', 'JUNE']);
});

test('revisions mark changed and new lines with the active color; cleaning sanitizes input', () => {
  const prev = sample().elements;
  const next = prev.map((e, i) => (i === 3 ? { ...e, text: 'Changed line.' } : e));
  next.splice(5, 0, el('action', 'A new line.'));
  const marked = markRevisions(prev, next, 'Blue');
  assert.equal(marked[3].revision, 'Blue');
  assert.equal(marked[5].revision, 'Blue');
  assert.equal(marked.filter((e) => e.revision).length, 2);
  const again = markRevisions(marked, marked.map((e, i) => (i === 0 ? { ...e, text: 'INT. NEW PLACE - DAY' } : e)), 'Pink');
  assert.deepEqual(again.filter((e) => e.revision).map((e) => e.revision), ['Pink', 'Blue', 'Blue']);
  assert.equal(markRevisions(prev, next, null)[3].revision, undefined, 'no active revision, no new marks');
  assert.equal(nextRevisionName([]), 'Blue');
  assert.equal(nextRevisionName(new Array(8).fill({})), 'Double White');
  assert.equal(REVISION_NAMES[9], 'Double White');
  const c = cleanDoc({ titlePage: { title: 'T\u0000' }, elements: [{ id: 'a', type: 'nope', text: 'x\ny', revision: 'Plaid' }, { id: 'a', type: 'scene', text: 'S', sceneNumber: '4b', omitted: true }] });
  assert.equal(c.elements[0].type, 'action');
  assert.equal(c.elements[0].text, 'x y');
  assert.equal(c.elements[0].revision, undefined);
  assert.notEqual(c.elements[1].id, 'a', 'duplicate ids get a new id');
  assert.equal(c.elements[1].sceneNumber, '4B');
  assert.equal(c.elements[1].text, 'OMITTED');
  assert.throws(() => cleanDoc({ elements: new Array(20001).fill({ type: 'action', text: '' }) }), RangeError);
});

test('merging two saves: both sides\' changes kept, conflicts keep yours and are counted', () => {
  const base = sample();
  const mine = { titlePage: { ...base.titlePage, author: 'Joey Eulo' }, elements: base.elements.map((e) => ({ ...e })) };
  const theirs = { titlePage: { ...base.titlePage }, elements: base.elements.map((e) => ({ ...e })) };
  mine.elements[1].text = 'Mine changed the action.';
  theirs.elements[3].text = 'Theirs changed the dialogue.';
  mine.elements.splice(2, 0, el('action', 'Mine added this.'));
  theirs.elements.push(el('action', 'Theirs added this at the end.'));
  theirs.elements.splice(9, 1); // they deleted the diner action
  mine.elements[11].text = 'Both edited, mine.'; // COOK
  theirs.elements[9].text = 'Both edited, theirs.'; // same COOK line (one earlier after their delete)
  const { doc, conflicts } = mergeDocs(base, mine, theirs);
  const texts = doc.elements.map((e) => e.text);
  assert.ok(texts.includes('Mine changed the action.'));
  assert.ok(texts.includes('Theirs changed the dialogue.'));
  assert.equal(texts.indexOf('Mine added this.'), texts.indexOf('Mine changed the action.') + 1);
  assert.equal(texts[texts.length - 1], 'Theirs added this at the end.');
  assert.ok(!texts.includes('Rain on the windows. <Neon> buzzes.'), 'their delete is kept');
  assert.ok(texts.includes('Both edited, mine.'));
  assert.equal(conflicts, 1);
  assert.equal(doc.titlePage.author, 'Joey Eulo');
});

test('Fountain: round trip through our reader and through Script & Breakdown\'s reader', () => {
  const doc = sample();
  doc.elements.push(el('action', 'BANG!'), el('character', 'DR.'), el('dialogue', 'Hello.'));
  const f = toFountain(doc);
  assert.match(f, /^Title: Static Bloom\n/);
  assert.match(f, /EXT\. ROOFTOP - DUSK #1#/);
  assert.match(f, /^\.FLASHBACK - THE BUS STOP #3#$/m);
  assert.match(f, /^Contact:\n {4}First Frame Films\n {4}joey@example\.com$/m);
  const back = fromFountain(f);
  assert.deepEqual(strip(back.elements), strip(doc.elements));
  assert.equal(back.titlePage.contact, 'First Frame Films\njoey@example.com');
  assert.equal(back.titlePage.draftDate, doc.titlePage.draftDate);
  const scenes = parseFountain(f);
  assert.deepEqual(scenes.map((s) => s.number), ['1', '2', '3']);
  assert.deepEqual(scenes[0].characters, ['RHEA', 'CAL']);
  assert.deepEqual(scenes[1].characters, ['COOK', 'RHEA']);
  assert.equal(scenes[2].heading, 'FLASHBACK - THE BUS STOP');
  // omitted scenes survive a round trip
  const om = fromFountain(toFountain({ titlePage: {}, elements: [el('scene', '', { omitted: true, sceneNumber: '7' })] }));
  assert.equal(om.elements[0].omitted, true);
  assert.equal(om.elements[0].sceneNumber, '7');
});

test('Final Draft: valid XML, scene numbers, notes, round trip', () => {
  const doc = sample();
  doc.elements[3].revision = 'Blue';
  const comments = [{ id: 1, element_id: doc.elements[3].id, parent_id: null, body: 'Is "quiet" right?', author_name: 'Renee', created_at: '2026-12-03T10:00:00Z' },
    { id: 2, element_id: doc.elements[3].id, parent_id: 1, body: 'Yes & keep it.', author_name: 'Joey', created_at: '2026-12-03T11:00:00Z' }];
  const sets = [{ name: 'Blue', startedAt: '2026-12-01T00:00:00Z' }];
  const plain = toFdx(doc, { revisionSets: sets });
  const notes = toFdx(doc, { withNotes: true, comments, revisionSets: sets });
  for (const x of [plain, notes]) wellFormed(x);
  assert.match(plain, /<FinalDraft DocumentType="Script" Template="No" Version="5">/);
  assert.match(plain, /<Paragraph Type="Scene Heading" Number="1">/);
  assert.match(plain, /<Text RevisionID="1">It&apos;s beautiful up here &amp; quiet\.<\/Text>/);
  assert.ok(!/ScriptNotes/.test(plain));
  assert.match(notes, /<ScriptNote [^>]*Name="Renee"[^>]*Range="\d+,\d+">/);
  assert.match(notes, /Joey: Yes &amp; keep it\./);
  const scenes = parseFdx(notes);
  assert.equal(scenes.length, 3);
  assert.deepEqual(scenes[0].characters, ['RHEA', 'CAL']);
  assert.match(scenes[1].body, /Rain on the windows\. <Neon> buzzes\./);
  const back = fromFdx(notes);
  assert.deepEqual(strip(back.elements), strip(doc.elements));
  assert.equal(back.titlePage.title, 'STATIC BLOOM');
  assert.equal(back.titlePage.author, 'Joseph A. Eulo');
  assert.equal(back.titlePage.source, 'Based on a true story');
  assert.match(back.titlePage.contact, /joey@example\.com/);
});

test('Word: a valid .docx package with Courier 12 and screenplay indents', async () => {
  const bytes = toDocx(sample());
  const files = unzipSync(bytes);
  for (const k of ['[Content_Types].xml', '_rels/.rels', 'word/_rels/document.xml.rels', 'word/document.xml', 'word/styles.xml']) assert.ok(files[k], k);
  const docXml = strFromU8(files['word/document.xml']);
  const styles = strFromU8(files['word/styles.xml']);
  for (const x of [docXml, styles, strFromU8(files['[Content_Types].xml'])]) wellFormed(x);
  assert.match(docXml, /<w:pStyle w:val="Dialogue"\/>/);
  assert.match(docXml, /<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="2160"/);
  assert.match(docXml, /<w:t xml:space="preserve">1<\/w:t><\/w:r><w:r><w:tab\/><\/w:r><w:r><w:t xml:space="preserve">EXT\. ROOFTOP - DUSK<\/w:t>/);
  assert.match(styles, /w:ascii="Courier New"/);
  assert.match(styles, /<w:sz w:val="24"\/>/);
  assert.match(styles, /w:styleId="Character">[\s\S]*?<w:ind w:left="3168"/);
  assert.match(styles, /w:styleId="Dialogue">[\s\S]*?<w:ind w:left="1440" w:right="2160"/);
  const file = { name: 'x.docx', arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  const parsed = await parseScriptFile(file);
  assert.equal(parsed.scenes.length >= 2, true);
  assert.ok(parsed.scenes.some((s) => s.characters.includes('COOK')));
});

test('RTF, HTML, text, CSV and JSON', () => {
  const doc = sample();
  doc.elements[1].revision = 'Pink';
  const rtf = toRtf(doc);
  assert.match(rtf, /^\{\\rtf1\\ansi/);
  assert.match(rtf, /\\margl2160/);
  assert.match(rtf, /\\li1440\\ri2160/);
  assert.equal((rtf.match(/\{/g) || []).length, (rtf.match(/\}/g) || []).length);
  const rs = buildScenes(classifyText(rtfToText(rtf)));
  assert.equal(rs.length, 2, 'shape-based readers only see INT/EXT headings, not FLASHBACK');
  assert.ok(rs[1].characters.includes('COOK'));

  const html = toHtml(doc);
  wellFormed(html, { html: true });
  assert.match(html, /<p class="scene-heading"><span class="num-l">1<\/span>EXT\. ROOFTOP - DUSK<span class="num-r">1<\/span><\/p>/);
  assert.match(html, /Rain on the windows\. &lt;Neon&gt; buzzes\./);
  assert.match(html, /\.dialogue\{margin:0 25% 0 16\.6%/);

  const txt = toText(doc);
  assert.match(txt, /^1     EXT\. ROOFTOP - DUSK$/m);
  assert.match(txt, /^ {28}RHEA$/m);
  assert.match(txt, /^ {16}It's beautiful up here & quiet\.$/m);
  const back = fromText(txt);
  assert.deepEqual(back.elements.map((e) => e.type), doc.elements.map((e) => e.type));
  assert.equal(back.elements[0].sceneNumber, '1');
  assert.equal(back.titlePage.title, 'STATIC BLOOM');
  assert.equal(buildScenes(classifyText(txt)).length, 2);

  const csv = toCsv(doc);
  const rows = csv.replace(/^﻿/, '').trim().split('\r\n');
  assert.equal(rows.length, doc.elements.length + 1);
  assert.equal(rows[0], '"Scene","Type","Text","Revision"');
  assert.equal(rows[2], '"1","Action","Rhea and Cal watch the city lights come on.","Pink"');
  assert.ok(rows.some((r) => r.startsWith('"2","Character","COOK"')));

  const json = toJson(doc, { title: 'Static Bloom', scenesLocked: true });
  const parsed = JSON.parse(json);
  assert.equal(parsed.format, 'ifc-screenplay');
  assert.equal(parsed.elements.length, doc.elements.length);
  assert.deepEqual(strip(fromJson(json).elements), strip(doc.elements));
  assert.deepEqual(strip(importScreenplay('x.json', json).elements), strip(doc.elements));
  assert.throws(() => fromJson('{"hello":1}'), /not a script/);
});

test('Celtx (best effort): a zip with project.rdf and the script HTML that the importer reads', async () => {
  const bytes = toCeltx(sample());
  const files = unzipSync(bytes);
  assert.ok(files['project.rdf'] && files['script-1.html']);
  wellFormed(strFromU8(files['project.rdf']));
  const html = strFromU8(files['script-1.html']);
  wellFormed(html, { html: true });
  assert.match(html, /<p class="sceneheading">EXT\. ROOFTOP - DUSK<\/p>/);
  assert.match(html, /<p class="dialog">More coffee\?<\/p>/);
  const parsed = await parseScriptFile({ name: 'x.celtx', arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
  assert.equal(parsed.scenes.length, 3);
});

test('PDF print view: Letter pages, margins, page numbers, scene numbers, revision marks and colors', () => {
  const doc = sample();
  doc.elements[9].revision = 'Blue';
  for (let i = 0; i < 70; i++) doc.elements.push(el('action', `Filler line ${i}.`));
  const html = toPrintHtml(doc, { revisionSets: [{ name: 'Blue', startedAt: '2026-12-01T12:00:00Z' }], colorPages: true });
  wellFormed(html, { html: true });
  assert.match(html, /@page\{size:8\.5in 11in;margin:0\}/);
  assert.match(html, /padding:1in 1in 0 1\.5in/);
  assert.match(html, /font-size:12pt/);
  assert.match(html, /<div class="pn">2\.<\/div>/);
  assert.ok(!/<div class="pn">1\.<\/div>/.test(html), 'page one has no number');
  assert.match(html, /<span class="sl">1<\/span>EXT\. ROOFTOP - DUSK<span class="sr">1<\/span>/);
  assert.match(html, /<span class="rv">\*<\/span>/);
  assert.match(html, /<div class="rh">Blue Rev\. /);
  assert.match(html, /style="background:#dbe8ff"/);
  assert.match(html, /padding-left:2\.2in">RHEA/);
  assert.equal((html.match(/class="page"/g) || []).length, paginate(doc.elements).length);
  const pdf = exportDoc('pdf', doc, {});
  assert.equal(pdf.filename, 'Static Bloom.pdf');
  assert.equal(EXPORTS.length, 11);
  for (const f of EXPORTS) assert.ok(exportDoc(f.id, doc, { title: 'Static Bloom' }).data.length > 100, f.id);
});

test('breakdown scenes: the shape Script & Breakdown imports, and back', () => {
  const doc = sample();
  doc.elements.push(el('scene', 'OMITTED', { omitted: true, sceneNumber: '3A' }));
  const scenes = toBreakdownScenes(doc, true);
  assert.equal(scenes.length, 3);
  for (const s of scenes) {
    assert.deepEqual(Object.keys(s).sort(), ['body', 'characters', 'eighths', 'heading', 'intExt', 'location', 'number', 'summary', 'timeOfDay']);
    assert.ok(s.eighths >= 1);
  }
  assert.deepEqual(scenes[0], {
    number: '1', heading: 'EXT. ROOFTOP - DUSK', intExt: 'EXT', location: 'ROOFTOP', timeOfDay: 'DUSK', eighths: scenes[0].eighths,
    summary: 'Rhea and Cal watch the city lights come on.', characters: ['RHEA', 'CAL'], body: scenes[0].body,
  });
  assert.match(scenes[0].body, /\n\nCAL\n\(dryly\)\nYou say that every time\./);
  assert.equal(scenes[2].intExt, '');
  const back = fromBreakdownScenes(scenes);
  assert.deepEqual(back.elements.slice(0, 4).map((e) => e.type), ['scene', 'action', 'character', 'dialogue']);
  assert.equal(back.elements.filter((e) => e.type === 'scene').length, 3);
});
