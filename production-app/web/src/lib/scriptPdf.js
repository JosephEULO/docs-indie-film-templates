// The script as a PDF, laid out like toPrintHtml in screenplay.js: Letter, Courier 12, an inch and a half on the left and an inch
// elsewhere, 55 lines to a page, page numbers from page 2, scene numbers on both sides, and an asterisk beside a revised line.
import { makePdf } from './pdf.js';
import { LAYOUT, latestRevision, paginate, revisionTint } from './screenplay.js';

const IN = 72; const LH = 12; const LEFT = 1.5 * IN; const CHAR = 7.2; const face = 'script';
export function scriptPdf(doc, { title, revisionSets = [], colorPages = false, sceneNumbers = true } = {}) {
  const tp = doc.titlePage || {}; const name = title || tp.title || 'Screenplay'; const pdf = makePdf({ title: name }); const right = pdf.W - IN; const say = (t, x, y, more) => pdf.text(t, x, y, { face, size: 12, ...more });
  if (Object.values(tp).some((v) => String(v ?? '').trim())) {
    pdf.page(); let y = 3.5 * IN; const mid = (LEFT + right) / 2;
    [[String(tp.title || '').toUpperCase(), 0], [tp.credit, 36], [tp.author, 24], [tp.source, 36]].forEach(([t, gap]) => { if (!String(t ?? '').trim()) return; y += gap; for (const line of String(t).split('\n')) { say(line, mid, y, { align: 'center' }); y += LH; } y -= LH; });
    const low = String(tp.contact ?? '').trim().split('\n'); low.forEach((t, i) => say(t, LEFT, pdf.H - IN - (low.length - 1 - i) * LH)); if (tp.draftDate) say(tp.draftDate, right, pdf.H - IN, { align: 'right' });
  }
  const dateOf = (n) => { const at = revisionSets.find((s) => s.name === n)?.startedAt; return at ? new Date(at).toLocaleDateString('en-US') : ''; };
  const pages = paginate(doc.elements);
  pages.forEach((page, i) => {
    pdf.page(); const rev = latestRevision(page.map((b) => b.el), revisionSets); if (rev && colorPages) pdf.box(0, 0, pdf.W, pdf.H, revisionTint(rev));
    if (rev) say(`${rev} Rev. ${dateOf(rev)}`.trim(), LEFT, 0.6 * IN); if (i) say(`${i + 1}.`, right, 0.6 * IN, { align: 'right' });
    let y = IN + 10;
    for (const b of page) {
      const lay = LAYOUT[b.el.type] || LAYOUT.action; y += b.before * LH;
      b.rows.forEach((r, j) => {
        if (lay.right) say(r, right, y, { align: 'right' }); else say(r, LEFT + lay.indent * IN, y);
        if (sceneNumbers && !j && b.el.type === 'scene' && b.el.sceneNumber) { say(b.el.sceneNumber, LEFT - 0.85 * IN, y); say(b.el.sceneNumber, LEFT + 6.15 * IN, y); }
        if (b.el.revision) say('*', LEFT + 6.15 * IN + CHAR * 5, y); y += LH;
      });
    }
  });
  return { bytes: pdf.save(), pages: pages.length, missed: [...pdf.missed] };
}
