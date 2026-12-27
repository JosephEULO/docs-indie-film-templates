// The same blocks as a page for the printer, or for saving as a PDF.
const e = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const facts = (list) => list.map(([k, v]) => `<div><span class="s">${e(k)}</span> ${e(v)}</div>`).join('');
const DRAW = {
  head: (b) => `<header><div><p class="l">${e(b.left.label)}</p>${b.left.lines.map(([n, r]) => `<div><b>${e(n)}</b> <span class="s">${e(r)}</span></div>`).join('')}</div>
    <div class="c"><h1>${e(b.mid.title)}</h1>${b.mid.big ? `<p class="l">${e(b.mid.label)}</p><p class="big">${e(b.mid.big)}</p><p>${b.mid.times.map(([k, v]) => `${e(k)} <b>${e(v)}</b>`).join(' &nbsp; ')}</p>` : ''}<p>${e(b.mid.foot)}</p></div>
    <div><p class="l">${e(b.right.label)}</p>${facts(b.right.facts)}</div></header>`,
  banner: (b) => `<p class="banner">${e(b.text)}</p>`,
  cols: (b) => `<div class="cols">${b.items.map((i) => `<div><p class="l">${e(i.label)}</p>${e(i.text)}${i.small ? `<div class="s">${e(i.small)}</div>` : ''}</div>`).join('')}</div>`,
  table: (b) => `<table><thead${b.head.some(Boolean) ? '' : ' style="visibility:collapse"'}><tr>${b.head.map((h, i) => `<th${b.widths[i] ? ` style="width:${b.widths[i]}px"` : ''}>${e(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr class="${r.tone || ''}">${r.cells.map((v, i) => `<td>${b.bold === i ? `<b>${e(v)}</b>` : e(v)}</td>`).join('')}</tr>`).join('') || `<tr><td class="s" colspan="${b.head.length}">${e(b.none)}</td></tr>`}</tbody></table>${b.foot ? `<p class="s">${e(b.foot)}</p>` : ''}`,
  depts: (b) => (b.groups.length ? `<div class="cols">${b.groups.map((g) => `<div><p class="l">${e(g.name)}${g.note ? `, ${e(g.note)}` : ''}</p>${g.rows.map((r) => `<div class="row ${r.tone || ''}"><span><b>${e(r.name)}</b> <span class="s">${e(r.role)}</span></span><span>${e(r.time)}</span></div>`).join('')}</div>`).join('')}</div>` : `<p class="s">${e(b.none)}</p>`),
  list: (b) => `${b.rows.map((r) => `<div class="item"><div class="row"><span><b>${e(r.name)}</b> <span class="s">${e(r.note)}</span></span><b>${e(r.state)}</b></div>${r.lines.map((l) => `<div class="s">${e(l)}</div>`).join('')}</div>`).join('') || `<p class="s">${e(b.none)}</p>`}${b.foot ? `<p class="s">${e(b.foot)}</p>` : ''}`,
  text: (b) => `<p class="pre">${e(b.text)}</p>`,
  swatches: (b) => `<div style="display:flex;gap:6px">${b.colors.map((k) => (/^#[0-9a-f]{6}$/i.test(k) ? `<div><i style="display:block;width:64px;height:36px;background:${k}"></i><span class="s">${k}</span></div>` : '')).join('')}</div>`,
  pictures: (b) => `<p class="s">${b.items.map((i, n) => `${n + 1}. ${e(i.note || 'A picture with no note')}`).join('<br>')}</p>`,
};
const CSS = `@page{margin:12mm}*{box-sizing:border-box}body{margin:0;font:12px/1.4 -apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#1c1914;-webkit-print-color-adjust:exact;print-color-adjust:exact}p{margin:0}
header{display:grid;grid-template-columns:1fr 1.3fr 1fr;gap:14px;padding-bottom:12px;border-bottom:2px solid #1c1914}.c{text-align:center}h1{font-size:20px;margin:0 0 4px}.big{font-size:32px;font-weight:700;line-height:1.1}.l{font-weight:600;color:#6b6353}.s{color:#6b6353;font-size:11px}
h2{font-size:13px;margin:0 0 5px;padding-bottom:3px;border-bottom:1px solid #cfc8b8}section{margin-top:14px;break-inside:avoid}.banner{padding:8px 10px;font-weight:700;text-align:center;background:#f7e2a0}.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
table{width:100%;border-collapse:collapse}th{text-align:left;color:#6b6353;font-weight:600;font-size:11px}th,td{padding:4px 8px 4px 0;border-bottom:1px solid #e4dece;vertical-align:top}.meal td{background:#f3eee0}.me,.me td{background:#f7e2a0}.wait,.wait td{color:#8a8270}.row{display:flex;justify-content:space-between;gap:8px;padding:2px 0}.item{padding:5px 0;border-bottom:1px solid #e4dece;break-inside:avoid;overflow-wrap:anywhere}.item b{white-space:normal}.pre{white-space:pre-wrap}`;

export const pageHtml = (title, blocks) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${e(title)}</title><style>${CSS}</style></head><body>${blocks.map((b) => `<section>${b.title ? `<h2>${e(b.title)}</h2>` : ''}${DRAW[b.kind](b)}</section>`).join('')}</body></html>`;
