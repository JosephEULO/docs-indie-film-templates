// Money screens for a project: Rates & Timecards, Expenses & Petty Cash, and the Live Budget Report.
// Each one only shows when its module is on. The pay math is shared with the Worker (worker/src/pay.js).
import { useState } from 'react';
import { get, post, put, patch, del, getToken, ApiError } from '../api.js';
import { Pill, ErrorNote, Loading, useAction, useLoad, useToast, fmtDate } from '../ui.jsx';
import { BUDGET_CATEGORIES, fmtMoney, clockLabel, weekStart, addDays } from '../../../worker/src/pay.js';
import './Money.css';

// --- Shared bits ---------------------------------------------------------------------------------------

export const money = (c) => (c === null || c === undefined ? '—' : fmtMoney(c));
export const hrs = (m) => (m === null || m === undefined ? '—' : `${(m / 60).toFixed(m % 60 ? 2 : 0)}h`);
export const centsToInput = (c) => (c === null || c === undefined ? '' : (c / 100).toFixed(2));
const isOn = (modules, id) => Boolean(modules?.find((m) => m.id === id)?.on);

export const CARD_STATUS = {
  draft: ['Draft', ''], submitted: ['Waiting for approval', 'info'], dept_approved: ['Department approved', 'gold'], approved: ['Approved', 'ok'], rejected: ['Sent back', 'bad'],
};
export const EXPENSE_STATUS = { submitted: ['Waiting for approval', 'info'], approved: ['Approved', 'ok'], rejected: ['Sent back', 'bad'], reimbursed: ['Paid back', 'ok'] };
export const PAID_WITH = [['petty_cash', 'Petty cash'], ['company_card', 'Company card'], ['own_money', 'My own money (pay me back)']];
export const UNIT_LABEL = { hour: 'per hour', day: 'per day', week: 'per week', flat: 'flat fee' };

export function StatusPill({ map, status }) {
  const [label, tone] = map[status] || [status, ''];
  return <Pill tone={tone}>{label}</Pill>;
}

export function Drawer({ title, onClose, children }) {
  return <><div className="scrim" onClick={onClose} /><aside className="drawer" role="dialog" aria-label={title}><button className="btn ghost sm close" type="button" onClick={onClose}>Close</button>{children}</aside></>;
}

/** The rate in plain words: "$400.00 per day" or "No cash rate (deferred)". */
export function rateLabel(r) {
  if (!r) return 'Not set';
  if (r.deferred) return 'No cash rate (deferred)';
  return `${fmtMoney(r.rateCents)} ${UNIT_LABEL[r.rateUnit] || ''}`;
}
export const kitLabel = (r) => (r && r.kitCents ? `${fmtMoney(r.kitCents)} ${UNIT_LABEL[r.kitUnit] || ''}` : 'None');

/** Downloads a CSV from the API (the sign-in token goes in a header, so a plain link won't do). */
export async function downloadCsv(path, fallbackName) {
  const token = getToken();
  const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({})));
  const blob = await res.blob();
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function Seg({ value, onChange, options, label }) {
  return <div className="seg" role="tablist" aria-label={label}>{options.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}>{l}</button>)}</div>;
}

const Field = ({ label, children }) => <div className="field"><label>{label}</label>{children}</div>;

// --- Rates & Timecards (project tab) -------------------------------------------------------------------

export function RatesTimecards({ project, isProducer, canEdit, modules }) {
  const ratesOn = isOn(modules, 'rates');
  const cardsOn = isOn(modules, 'timecards');
  const views = [...(cardsOn && canEdit ? [['cards', 'Timecards']] : []), ...(ratesOn && isProducer ? [['rates', 'Rates']] : []), ...(isProducer ? [['rules', 'Pay rules']] : [])];
  const [view, setView] = useState(views[0]?.[0]);
  if (!views.length) {
    return <section className="money panel panel-b"><p className="muted">Rates and timecards are only shown to producers and department heads. Ask your producer if you need to see them.</p></section>;
  }
  const active = views.some(([k]) => k === view) ? view : views[0][0];
  return (
    <div className="money stack">
      <p className="note">This app helps you track rates and hours and hands a clean file to whoever runs payroll. It isn't the employer of record and doesn't pay anyone.</p>
      {views.length > 1 && <div style={{ maxWidth: 420 }}><Seg value={active} onChange={setView} options={views} label="Rates and timecards" /></div>}
      {active === 'cards' && <Timecards project={project} isProducer={isProducer} />}
      {active === 'rates' && <Rates project={project} />}
      {active === 'rules' && <PayRules project={project} />}
    </div>
  );
}

function PayRules({ project }) {
  const r = useLoad(() => get(`/api/projects/${project.id}/pay-rules`), [project.id]);
  const [f, setF] = useState(null);
  const a = useAction();
  const toast = useToast();
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const v = f || { ot1: r.data.rules.ot1AfterMin / 60, ot2: r.data.rules.ot2AfterMin / 60, meal: r.data.rules.mealAfterMin / 60, penalty: centsToInput(r.data.rules.mealPenaltyCents) };
  const set = (k) => (e) => setF({ ...v, [k]: e.target.value });
  const save = () => a.run(async () => {
    await put(`/api/projects/${project.id}/pay-rules`, { ot1AfterMin: Math.round(Number(v.ot1) * 60), ot2AfterMin: Math.round(Number(v.ot2) * 60), mealAfterMin: Math.round(Number(v.meal) * 60), mealPenalty: v.penalty });
    toast('Pay rules saved'); setF(null); r.reload();
  });
  return (
    <section className="panel panel-b">
      <h3>Pay rules for {project.title}</h3>
      <p className="muted" style={{ marginTop: 6 }}>Timecards use these to flag overtime and meal penalties. Changes apply to timecards that aren't approved yet; approved ones keep the numbers they were approved with.</p>
      <div className="m-grid2">
        <Field label="Time and a half after (hours worked in a day)"><input type="text" inputMode="decimal" value={v.ot1} onChange={set('ot1')} /></Field>
        <Field label="Double time after (hours worked in a day)"><input type="text" inputMode="decimal" value={v.ot2} onChange={set('ot2')} /></Field>
        <Field label="Meal penalty after this many hours without a meal"><input type="text" inputMode="decimal" value={v.meal} onChange={set('meal')} /></Field>
        <Field label="Amount per meal penalty ($)"><input type="text" inputMode="decimal" value={v.penalty} onChange={set('penalty')} /></Field>
      </div>
      <p className="muted m-small" style={{ marginTop: 10 }}>Each time the meal limit goes by without a meal counts one penalty (so 12 hours with no meal is two). Day and weekly rates figure overtime from an hourly rate: the day rate over the regular hours, or the weekly rate over five days of regular hours.</p>
      <div className="row"><button className="btn gold" type="button" disabled={a.busy} onClick={save}>Save pay rules</button>
        <button className="btn ghost" type="button" onClick={() => setF({ ot1: 8, ot2: 12, meal: 6, penalty: '0.00' })}>Use the defaults</button></div>
      <ErrorNote error={a.error} />
    </section>
  );
}

function Rates({ project }) {
  const r = useLoad(() => get(`/api/projects/${project.id}/rates`), [project.id]);
  const [open, setOpen] = useState(null);
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const { people, lines } = r.data;
  const waiting = people.filter((p) => p.rate && !p.rate.accepted).length;
  return (
    <section className="panel">
      <div className="panel-h"><h3>Deal memo rates</h3><span className="muted m-small">{waiting ? `${waiting} waiting for the person to accept` : 'Rates sit next to the deal memo; the agreement wording never changes'}</span></div>
      <div className="tscroll"><table>
        <thead><tr><th>Person</th><th>Rate</th><th>Kit fee</th><th>Dates</th><th>Status</th></tr></thead>
        <tbody>
          {people.map((p) => (
            <tr key={p.id} className="click" onClick={() => setOpen(p)}>
              <td><b>{p.name}</b><div className="muted m-small">{p.role || (p.kind === 'actor' ? 'Cast' : 'Crew')}{p.department ? ` · ${p.department}` : ''}</div></td>
              <td>{rateLabel(p.rate)}</td>
              <td>{p.rate ? kitLabel(p.rate) : '—'}</td>
              <td className="muted">{p.rate?.startDate ? `${fmtDate(p.rate.startDate)}${p.rate.endDate ? ` to ${fmtDate(p.rate.endDate)}` : ''}` : '—'}</td>
              <td>{!p.rate ? <Pill>Not set</Pill> : p.rate.accepted ? <Pill tone="ok">Accepted</Pill> : <Pill tone="warn">{p.linked ? 'Waiting for them' : 'Not linked yet'}</Pill>}</td>
            </tr>
          ))}
          {!people.length && <tr><td colSpan={5} className="muted">Add cast and crew first, then set their rates here.</td></tr>}
        </tbody>
      </table></div>
      {open && <RateDrawer person={open} lines={lines} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); r.reload(); }} />}
    </section>
  );
}

function RateDrawer({ person, lines, onClose, onSaved }) {
  const x = person.rate;
  const [f, setF] = useState({
    deferred: x?.deferred || false, rate: x && !x.deferred ? centsToInput(x.rateCents) : '', rateUnit: x?.rateUnit || 'day', kit: x?.kitCents ? centsToInput(x.kitCents) : '',
    kitUnit: x?.kitUnit || 'day', startDate: x?.startDate || '', endDate: x?.endDate || '', note: x?.note || '', budgetLineId: x?.budgetLineId || '',
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const a = useAction();
  const toast = useToast();
  const save = () => a.run(async () => {
    try {
      const o = await put(`/api/people/${person.id}/rate`, f);
      toast(o.acceptanceReset ? 'Saved. They need to accept the new rate.' : 'Rate saved');
      onSaved();
    } catch (e) {
      if (e.data?.code !== 'rate_accepted') throw e;
      if (!window.confirm(`${e.message}\n\nChange it anyway?`)) return;
      await put(`/api/people/${person.id}/rate`, { ...f, confirmReset: true });
      toast('Saved. They need to accept the new rate.');
      onSaved();
    }
  });
  return (
    <Drawer title={`Rate for ${person.name}`} onClose={onClose}>
      <div className="money">
        <h2>{person.name}</h2>
        <p className="muted" style={{ marginTop: 4 }}>{person.role || (person.kind === 'actor' ? 'Cast' : 'Crew')}</p>
        <p className="note" style={{ marginTop: 12 }}>The rate is shown with their deal memo as an attachment. The agreement itself stays word for word as the lawyer approved it.</p>
        {x?.accepted && <p className="flag" style={{ marginTop: 10 }}>{person.name} accepted this rate. If you change it, they'll be asked to accept it again.</p>}
        <label className="m-check"><input className="chk" type="checkbox" checked={f.deferred} onChange={(e) => setF({ ...f, deferred: e.target.checked })} /> No cash rate (deferred or sweat equity)</label>
        {!f.deferred && <div className="m-grid2">
          <Field label="Rate ($)"><input type="text" inputMode="decimal" value={f.rate} onChange={set('rate')} placeholder="250.00" /></Field>
          <Field label="Paid"><select className="inp" value={f.rateUnit} onChange={set('rateUnit')}><option value="hour">Per hour</option><option value="day">Per day</option><option value="week">Per week (5 days)</option><option value="flat">Flat fee for the job</option></select></Field>
        </div>}
        <div className="m-grid2">
          <Field label="Kit or gear fee ($, optional)"><input type="text" inputMode="decimal" value={f.kit} onChange={set('kit')} placeholder="0.00" /></Field>
          <Field label="Kit fee is"><select className="inp" value={f.kitUnit} onChange={set('kitUnit')}><option value="day">Per day used</option><option value="week">Per week (5 days)</option><option value="flat">Flat, once</option></select></Field>
          <Field label="Start date"><input type="date" value={f.startDate} onChange={set('startDate')} /></Field>
          <Field label="End date"><input type="date" value={f.endDate} onChange={set('endDate')} /></Field>
        </div>
        <Field label="Note they'll see (optional)"><input type="text" value={f.note} onChange={set('note')} placeholder="Includes travel day" /></Field>
        {lines.length > 0 && <Field label="Budget line for their labor (only you see this)">
          <select className="inp" value={f.budgetLineId} onChange={set('budgetLineId')}><option value="">Use their department</option>{lines.map((l) => <option key={l.id} value={l.id}>{l.category}: {l.name}</option>)}</select></Field>}
        <div className="row"><button className="btn gold" type="button" disabled={a.busy} onClick={save}>Save rate</button></div>
        <ErrorNote error={a.error} />
      </div>
    </Drawer>
  );
}

const FILTERS = [['waiting', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Sent back'], ['all', 'All']];

function Timecards({ project, isProducer }) {
  const thisWeek = weekStart(new Date().toISOString().slice(0, 10));
  const [week, setWeek] = useState(thisWeek);
  const [filter, setFilter] = useState('waiting');
  const r = useLoad(() => get(`/api/projects/${project.id}/timecards${week ? `?week=${week}` : ''}`), [project.id, week]);
  const [picked, setPicked] = useState([]);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const a = useAction();
  const toast = useToast();
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const { cards, totals, weeks, canApprove } = r.data;
  const shown = cards.filter((c) => (filter === 'all' ? true : filter === 'waiting' ? ['submitted', 'dept_approved'].includes(c.status) : c.status === filter));
  const approvable = shown.filter((c) => ['submitted', 'dept_approved'].includes(c.status));
  const doIt = (fn, msg) => a.run(async () => { await fn(); if (msg) toast(msg); setPicked([]); setRejecting(null); setReason(''); r.reload(); });
  const weekOptions = [...new Set([thisWeek, ...weeks.map((x) => x.week)])].sort().reverse();
  const waitingCount = cards.filter((c) => ['submitted', 'dept_approved'].includes(c.status)).length;
  return (
    <>
      <div className="strip m-strip">
        <div className="stat"><div className="n">{waitingCount}</div><div className="l">Waiting for approval</div></div>
        <div className="stat"><div className="n">{hrs(totals.workedMin)}</div><div className="l">Hours worked</div></div>
        <div className={`stat${totals.ot15Min + totals.ot2Min ? ' alert' : ''}`}><div className="n">{hrs(totals.ot15Min + totals.ot2Min)}</div><div className="l">Overtime</div></div>
        {canApprove ? <div className="stat"><div className="n">{money(totals.grossCents)}</div><div className="l">Estimated gross</div></div>
          : <div className={`stat${totals.mealPenalties ? ' alert' : ''}`}><div className="n">{totals.mealPenalties}</div><div className="l">Meal penalties</div></div>}
      </div>
      <section className="panel">
        <div className="panel-h">
          <div className="row" style={{ marginTop: 0, alignItems: 'center' }}>
            <label className="select">Week of
              <select value={week} onChange={(e) => { setWeek(e.target.value); setPicked([]); }}>
                {weekOptions.map((wk) => <option key={wk} value={wk}>{fmtDate(wk)} to {fmtDate(addDays(wk, 6))}{wk === thisWeek ? ' (this week)' : ''}</option>)}
                <option value="">All weeks</option>
              </select></label>
            <div style={{ minWidth: 280 }}><Seg value={filter} onChange={(v) => { setFilter(v); setPicked([]); }} options={FILTERS} label="Show" /></div>
          </div>
          <div className="row" style={{ marginTop: 0 }}>
            {canApprove && <button className="btn gold sm" type="button" disabled={!picked.length || a.busy}
              onClick={() => doIt(async () => { const o = await post(`/api/projects/${project.id}/timecards/approve`, { ids: picked }); toast(`Approved ${o.approved}${o.skipped ? `, skipped ${o.skipped}` : ''}`); })}>Approve {picked.length || ''} selected</button>}
            {canApprove && <button className="btn sm" type="button" disabled={a.busy} onClick={() => a.run(() => downloadCsv(`/api/projects/${project.id}/timecards.csv${week ? `?week=${week}` : ''}`, 'timecards.csv'))}>Export approved for payroll (CSV)</button>}
          </div>
        </div>
        <div className="tscroll"><table>
          <thead><tr>
            {canApprove && <th><input className="chk" type="checkbox" aria-label="Select all waiting" checked={approvable.length > 0 && approvable.every((c) => picked.includes(c.id))}
              onChange={(e) => setPicked(e.target.checked ? approvable.map((c) => c.id) : [])} disabled={!approvable.length} /></th>}
            <th>Person</th><th>Day</th><th>Call to wrap</th><th className="m-num">Worked</th><th className="m-num">1.5x / 2x</th><th className="m-num">Meal pen.</th>
            {canApprove && <th className="m-num">Gross</th>}<th>Status</th><th />
          </tr></thead>
          <tbody>
            {shown.map((c) => (
              <tr key={c.id}>
                {canApprove && <td>{['submitted', 'dept_approved'].includes(c.status) && <input className="chk" type="checkbox" aria-label={`Select ${c.personName} ${c.workDate}`} checked={picked.includes(c.id)}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))} />}</td>}
                <td><b>{c.personName}</b><div className="muted m-small">{c.department || c.role || (c.kind === 'actor' ? 'Cast' : 'Crew')}</div></td>
                <td>{fmtDate(c.workDate)}{c.outsideDealDates && <div><Pill tone="warn">Outside deal dates</Pill></div>}</td>
                <td className="mono m-small">{clockLabel(c.call)} to {clockLabel(c.wrap)}
                  {c.meal1Out !== null && <div className="muted">Meal {clockLabel(c.meal1Out)} to {clockLabel(c.meal1In)}</div>}
                  {c.meal2Out !== null && <div className="muted">Meal {clockLabel(c.meal2Out)} to {clockLabel(c.meal2In)}</div>}
                  {c.kitUsed && <div className="muted">Kit used</div>}
                  {c.note && <div className="muted" style={{ fontFamily: 'var(--f-body)' }}>{c.note}</div>}</td>
                <td className="m-num">{c.hours ? hrs(c.hours.workedMin) : '—'}</td>
                <td className="m-num">{c.hours ? `${hrs(c.hours.ot15Min)} / ${hrs(c.hours.ot2Min)}` : '—'}</td>
                <td className="m-num">{c.hours?.mealPenalties ? <Pill tone="warn">{c.hours.mealPenalties}</Pill> : '0'}</td>
                {canApprove && <td className="m-num">{money(c.pay?.grossCents)}{c.pay?.notes?.length ? <div className="muted m-small" style={{ fontFamily: 'var(--f-body)', whiteSpace: 'normal' }}>{c.pay.notes.join('. ')}</div> : null}</td>}
                <td><StatusPill map={CARD_STATUS} status={c.status} />{c.deptApprovedBy && c.status === 'dept_approved' && <div className="muted m-small">by {c.deptApprovedBy}</div>}
                  {c.status === 'rejected' && c.rejectReason && <div className="muted m-small">{c.rejectReason}</div>}</td>
                <td>
                  <div className="m-actions">
                    {c.status === 'submitted' && <button className="btn sm" type="button" disabled={a.busy} onClick={() => doIt(() => post(`/api/timecards/${c.id}/dept-approve`), 'Department approval added')}>Dept. approve</button>}
                    {canApprove && ['submitted', 'dept_approved'].includes(c.status) && <button className="btn gold sm" type="button" disabled={a.busy} onClick={() => doIt(() => post(`/api/timecards/${c.id}/approve`), 'Approved')}>Approve</button>}
                    {canApprove && ['submitted', 'dept_approved', 'approved'].includes(c.status) && rejecting !== c.id && <button className="btn ghost sm" type="button" onClick={() => { setRejecting(c.id); setReason(''); }}>Send back</button>}
                  </div>
                  {rejecting === c.id && <form className="m-reject" onSubmit={(e) => { e.preventDefault(); doIt(() => post(`/api/timecards/${c.id}/reject`, { reason }), 'Sent back'); }}>
                    <input type="text" autoFocus placeholder="What needs fixing?" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="What needs fixing" />
                    <button className="btn sm" disabled={a.busy}>Send</button><button className="btn ghost sm" type="button" onClick={() => setRejecting(null)}>Cancel</button></form>}
                </td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={canApprove ? 10 : 8} className="muted">{filter === 'waiting' ? 'Nothing waiting for approval this week.' : 'No timecards here yet.'} Cast and crew enter their hours from their My work page.</td></tr>}
          </tbody>
        </table></div>
        <div className="panel-b"><ErrorNote error={a.error} />{!isProducer && <p className="muted m-small">As a department head you can add a first approval. The producer gives the final approval.</p>}</div>
      </section>
    </>
  );
}

// --- Expenses & Petty Cash (project tab) ---------------------------------------------------------------

const blankExpense = (holder) => ({ spentOn: new Date().toISOString().slice(0, 10), vendor: '', amount: '', category: 'Other', budgetLineId: '', paidWith: 'company_card', holder: holder || '',
  receiptUrl: '', noReceipt: false, noReceiptReason: '', tags: '', description: '' });
export const expenseToForm = (e) => ({ spentOn: e.spentOn, vendor: e.vendor, amount: centsToInput(e.amountCents), category: e.category, budgetLineId: e.budgetLineId || '', paidWith: e.paidWith,
  holder: e.holderKey || '', receiptUrl: e.receiptUrl, noReceipt: !e.receiptUrl, noReceiptReason: e.noReceiptReason, tags: (e.tags || []).join(', '), description: e.description });

/** The expense form, used by the studio team here and by cast and crew on their My work page. */
export function ExpenseForm({ initial, holders = [], lines = [], categories = BUDGET_CATEGORIES, fixedHolderLabel, onSubmit, submitLabel = 'Send for approval' }) {
  const [f, setF] = useState(initial);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const a = useAction();
  const send = () => a.run(async () => {
    const body = { ...f, receiptUrl: f.noReceipt ? '' : f.receiptUrl.trim(), noReceiptReason: f.noReceipt ? f.noReceiptReason : '' };
    await onSubmit(body);
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div className="m-grid2">
        <Field label="Date"><input type="date" required value={f.spentOn} onChange={set('spentOn')} /></Field>
        <Field label="Amount ($)"><input type="text" inputMode="decimal" required value={f.amount} onChange={set('amount')} placeholder="0.00" /></Field>
      </div>
      <Field label="Where (vendor or store)"><input type="text" required value={f.vendor} onChange={set('vendor')} placeholder="Hardware store" /></Field>
      <Field label="What for (optional)"><input type="text" value={f.description} onChange={set('description')} placeholder="Gaffer tape and clamps" /></Field>
      {lines.length > 0 && <Field label="Budget line (optional)"><select className="inp" value={f.budgetLineId} onChange={(e) => {
        const l = lines.find((x) => x.id === e.target.value); setF({ ...f, budgetLineId: e.target.value, category: l ? l.category : f.category });
      }}><option value="">Not on a line</option>{lines.map((l) => <option key={l.id} value={l.id}>{l.category}: {l.name}</option>)}</select></Field>}
      <Field label="Budget category"><select className="inp" value={f.category} disabled={Boolean(f.budgetLineId)} onChange={set('category')}>{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
      <Field label="How was it paid?"><Seg value={f.paidWith} onChange={(v) => setF({ ...f, paidWith: v })} options={PAID_WITH.map(([k, l]) => [k, k === 'own_money' ? 'Own money' : l])} label="How was it paid" /></Field>
      {f.paidWith === 'own_money' && <p className="muted m-small" style={{ marginTop: 6 }}>Once it's approved, the producer marks it paid back.</p>}
      {f.paidWith === 'petty_cash' && (fixedHolderLabel
        ? <p className="muted m-small" style={{ marginTop: 6 }}>Comes out of {fixedHolderLabel}.</p>
        : <Field label="Whose petty cash?"><select className="inp" value={f.holder} onChange={set('holder')}><option value="">Pick a person</option>{holders.map((h) => <option key={h.key} value={h.key}>{h.name}</option>)}</select></Field>)}
      <label className="m-check"><input className="chk" type="checkbox" checked={f.noReceipt} onChange={(e) => setF({ ...f, noReceipt: e.target.checked })} /> I don't have a receipt</label>
      {f.noReceipt
        ? <Field label="Why not?"><input type="text" value={f.noReceiptReason} onChange={set('noReceiptReason')} placeholder="Cash at a street vendor" /></Field>
        : <Field label="Link to the receipt (a photo or PDF in your cloud storage)"><input type="url" value={f.receiptUrl} onChange={set('receiptUrl')} placeholder="https://" /></Field>}
      <Field label="Tags (optional, separated by commas)"><input type="text" value={f.tags} onChange={set('tags')} placeholder="day 3, reshoot" /></Field>
      <div className="row"><button className="btn gold" disabled={a.busy}>{submitLabel}</button></div>
      <ErrorNote error={a.error} />
    </form>
  );
}

export function Receipt({ e }) {
  if (e.receiptUrl && e.receiptUrl.startsWith('https://')) return <a href={e.receiptUrl} target="_blank" rel="noreferrer noopener">Receipt</a>;
  return <span className="muted m-small">No receipt{e.noReceiptReason ? `: ${e.noReceiptReason}` : ''}</span>;
}

export function Expenses({ project, isProducer }) {
  const r = useLoad(() => get(`/api/projects/${project.id}/expenses`), [project.id]);
  const [drawer, setDrawer] = useState(null); // { expense? }
  const [filter, setFilter] = useState('waiting');
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const a = useAction();
  const toast = useToast();
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const { expenses, balances, holders, lines, categories, canApprove, totals, me } = r.data;
  const shown = expenses.filter((e) => (filter === 'all' ? true : filter === 'waiting' ? e.status === 'submitted' : filter === 'approved' ? ['approved', 'reimbursed'].includes(e.status) : e.status === filter));
  const doIt = (fn, msg) => a.run(async () => { await fn(); toast(msg); setRejecting(null); setReason(''); r.reload(); });
  return (
    <div className="money stack">
      <div className="strip m-strip">
        <div className="stat"><div className="n">{money(totals.waitingCents)}</div><div className="l">Waiting for approval</div></div>
        <div className="stat"><div className="n">{money(totals.approvedCents)}</div><div className="l">Approved</div></div>
        <div className={`stat${totals.toReimburseCents ? ' alert' : ''}`}><div className="n">{money(totals.toReimburseCents)}</div><div className="l">To pay back</div></div>
        <div className="stat"><div className="n">{money(balances.reduce((s, b) => s + b.balanceCents, 0))}</div><div className="l">Petty cash out</div></div>
      </div>
      <section className="panel">
        <div className="panel-h"><h3>{canApprove ? 'Expenses' : 'Your expenses'}</h3>
          <div className="row" style={{ marginTop: 0, alignItems: 'center' }}>
            <div style={{ minWidth: 300 }}><Seg value={filter} onChange={setFilter} options={[['waiting', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Sent back'], ['all', 'All']]} label="Show" /></div>
            <button className="btn gold sm" type="button" onClick={() => setDrawer({})}>+ Add expense</button>
          </div></div>
        <div className="tscroll"><table>
          <thead><tr><th>Date</th><th>Where</th><th>Category</th><th className="m-num">Amount</th><th>Paid with</th><th>Receipt</th>{canApprove && <th>From</th>}<th>Status</th><th /></tr></thead>
          <tbody>
            {shown.map((e) => (
              <tr key={e.id}>
                <td>{fmtDate(e.spentOn)}</td>
                <td><b>{e.vendor}</b>{e.description && <div className="muted m-small">{e.description}</div>}{e.tags.length > 0 && <div className="m-tags" style={{ marginTop: 4 }}>{e.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>}</td>
                <td className="m-small">{e.category}{e.budgetLineId && <div className="muted">{lines.find((l) => l.id === e.budgetLineId)?.name}</div>}</td>
                <td className="m-num">{money(e.amountCents)}</td>
                <td className="m-small">{PAID_WITH.find(([k]) => k === e.paidWith)?.[1].replace(' (pay me back)', '')}{e.holderName && <div className="muted">{e.holderName}</div>}</td>
                <td><Receipt e={e} /></td>
                {canApprove && <td className="m-small">{e.submitterName}{e.personId && <div className="muted">Cast/crew</div>}</td>}
                <td><StatusPill map={EXPENSE_STATUS} status={e.status} />{e.status === 'rejected' && e.rejectReason && <div className="muted m-small">{e.rejectReason}</div>}</td>
                <td><div className="m-actions">
                  {e.mine && !e.personId && ['submitted', 'rejected'].includes(e.status) && <button className="btn ghost sm" type="button" onClick={() => setDrawer({ expense: e })}>{e.status === 'rejected' ? 'Fix and resend' : 'Edit'}</button>}
                  {canApprove && e.status === 'submitted' && <button className="btn gold sm" type="button" disabled={a.busy} onClick={() => doIt(() => post(`/api/expenses/${e.id}/approve`), 'Approved')}>Approve</button>}
                  {canApprove && e.status === 'approved' && e.paidWith === 'own_money' && <button className="btn sm" type="button" disabled={a.busy} onClick={() => doIt(() => post(`/api/expenses/${e.id}/reimbursed`), 'Marked paid back')}>Mark paid back</button>}
                  {canApprove && ['submitted', 'approved'].includes(e.status) && rejecting !== e.id && <button className="btn ghost sm" type="button" onClick={() => { setRejecting(e.id); setReason(''); }}>Send back</button>}
                </div>
                {rejecting === e.id && <form className="m-reject" onSubmit={(ev) => { ev.preventDefault(); doIt(() => post(`/api/expenses/${e.id}/reject`, { reason }), 'Sent back'); }}>
                  <input type="text" autoFocus placeholder="What needs fixing?" value={reason} onChange={(ev) => setReason(ev.target.value)} aria-label="What needs fixing" />
                  <button className="btn sm" disabled={a.busy}>Send</button><button className="btn ghost sm" type="button" onClick={() => setRejecting(null)}>Cancel</button></form>}
                </td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={canApprove ? 9 : 8} className="muted">Nothing here yet.</td></tr>}
          </tbody>
        </table></div>
        <div className="panel-b"><ErrorNote error={a.error} /></div>
      </section>
      <PettyCash project={project} balances={balances} holders={holders} canApprove={canApprove} onChange={r.reload} />
      {drawer && <Drawer title={drawer.expense ? 'Edit expense' : 'Add expense'} onClose={() => setDrawer(null)}>
        <div className="money">
          <h2>{drawer.expense ? (drawer.expense.status === 'rejected' ? 'Fix and resend' : 'Edit expense') : 'Add an expense'}</h2>
          {drawer.expense?.status === 'rejected' && drawer.expense.rejectReason && <p className="flag" style={{ marginTop: 10 }}><b>Sent back:</b> {drawer.expense.rejectReason}</p>}
          <ExpenseForm key={drawer.expense?.id || 'new'} initial={drawer.expense ? expenseToForm(drawer.expense) : blankExpense(isProducer ? '' : me)} holders={holders} lines={lines} categories={categories}
            fixedHolderLabel={canApprove ? null : 'your petty cash'}
            onSubmit={async (body) => {
              if (drawer.expense) await patch(`/api/expenses/${drawer.expense.id}`, body); else await post(`/api/projects/${project.id}/expenses`, body);
              toast(drawer.expense ? 'Sent again for approval' : 'Sent for approval'); setDrawer(null); r.reload();
            }} />
        </div>
      </Drawer>}
    </div>
  );
}

function PettyCash({ project, balances, holders, canApprove, onChange }) {
  const [f, setF] = useState({ holder: '', kind: 'issue', amount: '', note: '', date: new Date().toISOString().slice(0, 10) });
  const a = useAction();
  const toast = useToast();
  if (!canApprove && !balances.length) return null;
  return (
    <section className="panel">
      <div className="panel-h"><h3>Petty cash</h3><span className="muted m-small">Balance = cash handed out, minus cash handed back, minus approved petty cash spending</span></div>
      <div className="tscroll"><table>
        <thead><tr><th>Who has it</th><th className="m-num">Handed out</th><th className="m-num">Handed back</th><th className="m-num">Spent (approved)</th><th className="m-num">Waiting</th><th className="m-num">Balance</th></tr></thead>
        <tbody>
          {balances.map((b) => (
            <tr key={b.holderKey}><td><b>{b.holderName || 'Unknown'}</b></td><td className="m-num">{money(b.issuedCents)}</td><td className="m-num">{money(b.returnedCents)}</td>
              <td className="m-num">{money(b.spentCents)}</td><td className="m-num">{b.pendingCents ? money(b.pendingCents) : '—'}</td>
              <td className="m-num">{b.balanceCents < 0 ? <Pill tone="bad">{money(b.balanceCents)}</Pill> : <b>{money(b.balanceCents)}</b>}</td></tr>
          ))}
          {!balances.length && <tr><td colSpan={6} className="muted">No petty cash handed out yet.</td></tr>}
        </tbody>
      </table></div>
      {canApprove && <form className="panel-b" onSubmit={(e) => { e.preventDefault(); a.run(async () => { await post(`/api/projects/${project.id}/petty-cash`, f); toast(f.kind === 'issue' ? 'Petty cash handed out' : 'Cash return recorded'); setF({ ...f, amount: '', note: '' }); onChange(); }); }}>
        <h3>Hand out or take back cash</h3>
        <div className="m-grid3">
          <Field label="Who"><select className="inp" value={f.holder} onChange={(e) => setF({ ...f, holder: e.target.value })}><option value="">Pick a person</option>{holders.map((h) => <option key={h.key} value={h.key}>{h.name}{h.kind === 'person' ? ' (cast/crew)' : ''}</option>)}</select></Field>
          <Field label="What"><select className="inp" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="issue">Hand out a float</option><option value="return">They handed cash back</option></select></Field>
          <Field label="Amount ($)"><input type="text" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="200.00" /></Field>
          <Field label="Date"><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <div style={{ gridColumn: 'span 2' }}><Field label="Note (optional)"><input type="text" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Art department float" /></Field></div>
        </div>
        <div className="row"><button className="btn sm" disabled={a.busy}>Record it</button></div>
        <ErrorNote error={a.error} />
      </form>}
    </section>
  );
}

// --- Live Budget Report (project tab) ------------------------------------------------------------------

function Bar({ pct, over }) {
  const w = Math.max(0, Math.min(100, pct ?? (over ? 100 : 0)));
  return <div className={`m-bar${over ? ' over' : (pct ?? 0) >= 90 ? ' near' : ''}`} aria-hidden="true"><span style={{ width: `${w}%` }} /></div>;
}
const pctLabel = (p, over) => (p === null ? (over ? 'No budget' : '—') : `${p}%`);

export function BudgetReport({ project, isProducer }) {
  const r = useLoad(() => get(`/api/projects/${project.id}/budget`), [project.id]);
  const [editing, setEditing] = useState(null);
  const [nl, setNl] = useState({ category: 'Camera', name: '', planned: '' });
  const a = useAction();
  const toast = useToast();
  if (!isProducer) return <section className="money panel panel-b"><p className="muted">The budget report is shown to producers.</p></section>;
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const { categories, totals, notes, sources, categoryList } = r.data;
  const doIt = (fn, msg) => a.run(async () => { await fn(); toast(msg); setEditing(null); r.reload(); });
  return (
    <div className="money stack">
      <div className="strip m-strip">
        <div className="stat"><div className="n">{money(totals.plannedCents)}</div><div className="l">Planned</div></div>
        <div className="stat"><div className="n">{money(totals.actualCents)}</div><div className="l">Actual so far</div></div>
        <div className={`stat${totals.remainingCents < 0 ? ' alert' : ''}`}><div className="n">{money(totals.remainingCents)}</div><div className="l">{totals.remainingCents < 0 ? 'Over budget' : 'Remaining'}</div></div>
        <div className={`stat${totals.over ? ' alert' : ''}`}><div className="n">{pctLabel(totals.pctUsed, totals.over)}</div><div className="l">Used</div></div>
      </div>
      {notes.map((n) => <p key={n} className="note">{n}</p>)}
      <section className="panel">
        <div className="panel-h"><h3>Budget vs actual</h3>
          <button className="btn sm" type="button" disabled={a.busy} onClick={() => a.run(() => downloadCsv(`/api/projects/${project.id}/budget.csv`, 'budget.csv'))}>Export CSV</button></div>
        <div className="tscroll"><table>
          <thead><tr><th>Category and line</th><th className="m-num">Planned</th><th className="m-num">Actual</th><th className="m-num">Remaining</th><th>Used</th><th /></tr></thead>
          <tbody>
            {categories.map((c) => [
              <tr key={c.category} className="m-cat">
                <td>{c.category}{c.over && <> <Pill tone="bad">Over budget</Pill></>}</td>
                <td className="m-num">{money(c.plannedCents)}</td><td className="m-num">{money(c.actualCents)}</td><td className="m-num">{money(c.remainingCents)}</td>
                <td>{pctLabel(c.pctUsed, c.over)}<Bar pct={c.pctUsed} over={c.over} /></td><td />
              </tr>,
              ...c.lines.map((l) => (editing?.id === l.id
                ? <tr key={l.id} className="m-line"><td colSpan={6}>
                  <form className="row" style={{ marginTop: 0 }} onSubmit={(e) => { e.preventDefault(); doIt(() => patch(`/api/budget-lines/${l.id}`, editing), 'Line saved'); }}>
                    <select className="inp" style={{ width: 'auto' }} value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} aria-label="Category">{categoryList.map((x) => <option key={x}>{x}</option>)}</select>
                    <input type="text" style={{ flex: '1 1 160px', width: 'auto' }} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} aria-label="Line name" />
                    <input type="text" inputMode="decimal" style={{ width: 120 }} value={editing.planned} onChange={(e) => setEditing({ ...editing, planned: e.target.value })} aria-label="Planned amount" />
                    <button className="btn gold sm" disabled={a.busy}>Save</button><button className="btn ghost sm" type="button" onClick={() => setEditing(null)}>Cancel</button>
                  </form></td></tr>
                : <tr key={l.id} className="m-line">
                  <td>{l.name}{l.over && <> <Pill tone="bad">Over</Pill></>}</td>
                  <td className="m-num">{money(l.plannedCents)}</td><td className="m-num">{money(l.actualCents)}</td><td className="m-num">{money(l.remainingCents)}</td>
                  <td>{pctLabel(l.pctUsed, l.over)}<Bar pct={l.pctUsed} over={l.over} /></td>
                  <td><div className="m-actions">
                    <button className="ic" type="button" onClick={() => setEditing({ id: l.id, category: c.category, name: l.name, planned: centsToInput(l.plannedCents) })}>Edit</button>
                    <button className="ic" type="button" onClick={() => { if (window.confirm(`Remove the line "${l.name}"? Spending on it stays in ${c.category}.`)) doIt(() => del(`/api/budget-lines/${l.id}`), 'Line removed'); }}>Remove</button>
                  </div></td>
                </tr>)),
              ...(c.unassignedCents ? [<tr key={`${c.category}-u`} className="m-line"><td className="muted">Not on a budget line</td><td className="m-num muted">—</td><td className="m-num">{money(c.unassignedCents)}</td><td /><td /><td /></tr>] : []),
            ])}
            {!categories.length && <tr><td colSpan={6} className="muted">No budget lines yet. Add your first line below.</td></tr>}
            {categories.length > 0 && <tr className="m-cat"><td>Total</td><td className="m-num">{money(totals.plannedCents)}</td><td className="m-num">{money(totals.actualCents)}</td><td className="m-num">{money(totals.remainingCents)}</td><td>{pctLabel(totals.pctUsed, totals.over)}</td><td /></tr>}
          </tbody>
        </table></div>
        <form className="panel-b" onSubmit={(e) => { e.preventDefault(); doIt(async () => { await post(`/api/projects/${project.id}/budget/lines`, nl); setNl({ ...nl, name: '', planned: '' }); }, 'Line added'); }}>
          <h3>Add a budget line</h3>
          <div className="m-grid3">
            <Field label="Category"><select className="inp" value={nl.category} onChange={(e) => setNl({ ...nl, category: e.target.value })}>{categoryList.map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Line"><input type="text" value={nl.name} onChange={(e) => setNl({ ...nl, name: e.target.value })} placeholder="Camera package rental" /></Field>
            <Field label="Planned ($)"><input type="text" inputMode="decimal" value={nl.planned} onChange={(e) => setNl({ ...nl, planned: e.target.value })} placeholder="1500.00" /></Field>
          </div>
          <div className="row"><button className="btn sm" disabled={a.busy}>Add line</button></div>
          <ErrorNote error={a.error} />
        </form>
      </section>
      <section className="panel panel-b">
        <h3>How actuals are counted</h3>
        <ul className="muted m-small" style={{ paddingLeft: 18, marginTop: 8 }}>
          <li>{sources.timecards ? 'Approved timecards count as labor. Cast count under Cast; crew count under their department (Camera, Sound, Grip & Electric and so on), or Crew labor if it isn\'t clear. You can point someone\'s labor at a budget line from their rate.' : 'Timecards are off, so labor isn\'t counted.'}</li>
          <li>{sources.expenses ? 'Approved expenses count under the category or budget line they were filed under.' : 'Expenses are off, so receipts aren\'t counted.'}</li>
          <li>Flat fees and flat kit fees count once, after the person's first approved timecard. Deferred pay isn't cash, so it isn't counted.</li>
        </ul>
      </section>
    </div>
  );
}
