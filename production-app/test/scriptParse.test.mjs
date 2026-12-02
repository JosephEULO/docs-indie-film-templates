import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { parseFountain, parseFdx, splitHeading, rtfToText, buildScenes, classifyText, parseScriptFile } from '../web/src/lib/scriptParse.js';

const FOUNTAIN = `Title: Static Bloom
Author: Sample

EXT. ROOFTOP - DUSK

Rhea and Cal watch the city lights come on.

RHEA
It's beautiful up here.

CAL (V.O.)
You say that every time.

INT. ALL-NIGHT DINER - NIGHT #4#

Rain on the windows. Rhea slides a matchbook across the table.

RHEA
The bus leaves at six.

COOK
More coffee?

CUT TO:

.FLASHBACK - THE BUS STOP

JUNE
Nobody's coming.
`;

test('scene headings split into their parts', () => {
  assert.deepEqual(splitHeading('INT. ALL-NIGHT DINER - NIGHT'), { number: '', intExt: 'INT', location: 'ALL-NIGHT DINER', timeOfDay: 'NIGHT' });
  assert.deepEqual(splitHeading('12A EXT./INT. CAR - MOVING - DAY 12A'), { number: '12A', intExt: 'EXT./INT', location: 'CAR - MOVING', timeOfDay: 'DAY' });
  assert.equal(splitHeading('Rain on the windows.'), null);
});

test('Fountain: scenes, numbers, characters (extensions removed), forced headings', () => {
  const s = parseFountain(FOUNTAIN);
  assert.equal(s.length, 3);
  assert.equal(s[0].heading, 'EXT. ROOFTOP - DUSK');
  assert.deepEqual(s[0].characters, ['RHEA', 'CAL']);
  assert.equal(s[1].number, '4');
  assert.deepEqual(s[1].characters, ['RHEA', 'COOK']);
  assert.equal(s[1].summary.startsWith('Rain on the windows'), true);
  assert.equal(s[2].heading, 'FLASHBACK - THE BUS STOP');
  assert.ok(s.every((x) => x.eighths >= 1));
});

test('Final Draft FDX', () => {
  const xml = `<?xml version="1.0"?><FinalDraft><Content>
  <Paragraph Number="1" Type="Scene Heading"><Text>INT. RHEA'S APARTMENT - NIGHT</Text></Paragraph>
  <Paragraph Type="Action"><Text>June shows up </Text><Text Style="Bold">soaked</Text></Paragraph>
  <Paragraph Type="Character"><Text>JUNE (O.S.)</Text></Paragraph>
  <Paragraph Type="Dialogue"><Text>Let me in &amp; I'll explain.</Text></Paragraph>
  <Paragraph Number="2" Type="Scene Heading"><Text>EXT. BUS STOP - NIGHT</Text></Paragraph>
  </Content></FinalDraft>`;
  const s = parseFdx(xml);
  assert.equal(s.length, 2);
  assert.equal(s[0].heading, "INT. RHEA'S APARTMENT - NIGHT");
  assert.deepEqual(s[0].characters, ['JUNE']);
  assert.equal(s[0].summary, 'June shows up soaked');
  assert.match(s[0].body, /Let me in & I'll explain/);
});

test('RTF text and plain-text layout (as PDFs and Word files give it)', () => {
  const rtf = String.raw`{\rtf1\ansi{\fonttbl{\f0 Courier;}}\f0 INT. KITCHEN - DAY\par\par Mom stirs a pot.\par\par MOM\par Dinner\'92s ready.\par}`;
  const s = buildScenes(classifyText(rtfToText(rtf)));
  assert.equal(s.length, 1);
  assert.deepEqual(s[0].characters, ['MOM']);
  const pdfLike = '1 INT. GARAGE - NIGHT 1\nThe car won\'t start.\nLEO\n(muttering)\nCome on.\n2.\n2 EXT. STREET - DAY 2\nLEO\nFinally.';
  const p = buildScenes(classifyText(pdfLike));
  assert.deepEqual(p.map((x) => x.number), ['1', '2']);
  assert.deepEqual(p.map((x) => x.heading), ['INT. GARAGE - NIGHT', 'EXT. STREET - DAY']);
});

test('zipped formats: Highland and Word', async () => {
  const fileOf = (name, bytes) => ({ name, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
  const highland = zipSync({ 'Static Bloom.textbundle/text.md': strToU8(FOUNTAIN) });
  const h = await parseScriptFile(fileOf('static.highland', highland));
  assert.equal(h.scenes.length, 3);
  const docx = zipSync({ 'word/document.xml': strToU8('<w:document><w:body><w:p><w:r><w:t>INT. DINER - NIGHT</w:t></w:r></w:p><w:p><w:r><w:t>COOK</w:t></w:r></w:p><w:p><w:r><w:t>Order up.</w:t></w:r></w:p></w:body></w:document>') });
  const d = await parseScriptFile(fileOf('draft.docx', docx));
  assert.deepEqual(d.scenes[0].characters, ['COOK']);
  await assert.rejects(parseScriptFile(fileOf('x.pages', new Uint8Array([1]))), /isn't supported/);
});
