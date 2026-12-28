// The person's own pay on their My work page: their rate to accept, their timecards and their expenses.
// Renders nothing while the Rates, Timecards and Expenses modules are all off.
import { useState } from 'react';
import { get, post, patch, del } from '../api.js';
import { Pill, ErrorNote, Loading, useAction, useLoad, useToast, fmtDate } from '../ui.jsx';
import { computeDay, payForDay, parseClock, clockLabel } from '../../../worker/src/pay.js';
import { money, hrs, rateLabel, kitLabel, StatusPill, CARD_STATUS, EXPENSE_STATUS, PAID_WITH, ExpenseForm, expenseToForm, Receipt } from './Money.jsx';
import './Money.css';

const toHHMM = (m) => (m === null || m === undefined ? '' : `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

export default function MyPay({ personId, person, project }) {
  const r = useLoad(() => get(`/api/me/work/${personId}/pay`), [personId]);
  if (r.loading) return null;
  if (r.error) {
    if (r.error.data?.code === 'module_off' || r.error.status === 403 || r.error.status === 404) return null;
    return <div style={{ marginTop: 16 }}><ErrorNote error={r.error} /></div>;
  }
  const d = r.data;
  return (
    <div className="money">
      {d.modules.rates && <MyRate personId={personId} rate={d.rate} projectTitle={project?.title} onChange={r.reload} />}
      {d.modules.timecards && <MyTimecards personId={personId} data={d} onChange={r.reload} />}
      {d.modules.expenses && <MyExpenses personId={personId} data={d} onChange={r.reload} />}
    </div>
  );
}

function MyRate({ personId, rate, projectTitle, onChange }) {
  const a = useAction();
  const toast = useToast();
  return (
    <section className="panel panel-b" style={{ marginTop: 16 }}>
      <h3>Your rate</h3>
      {!rate ? <p className="muted" style={{ marginTop: 6 }}>The producer hasn't added your rate yet. You'll see it here when they do.</p> : <>
        <p className="muted" style={{ marginTop: 6 }}>This goes with your deal memo for {projectTitle || 'the project'} as an attachment. Your agreement's wording doesn't change.</p>
        <div className="m-rate">
          <div><span>Rate</span><b>{rateLabel(rate)}</b></div>
          <div><span>Kit or gear fee</span><b>{kitLabel(rate)}</b></div>
          {(rate.startDate || rate.endDate) && <div><span>Dates</span><b>{rate.startDate ? fmtDate(rate.startDate) : '—'} to {rate.endDate ? fmtDate(rate.endDate) : '—'}</b></div>}
        </div>
        {rate.note && <p style={{ marginTop: 10 }}>{rate.note}</p>}
        {rate.accepted
          ? <p className="row" style={{ alignItems: 'center' }}><Pill tone="ok">Accepted</Pill><span className="muted m-small">on {fmtDate(rate.acceptedAt?.slice(0, 10))}</span></p>
          : <>
            <p className="note" style={{ marginTop: 12 }}>Please look this over. If it's right, accept it. If something's off, talk to your producer before you accept.</p>
            <div className="row"><button className="btn gold" type="button" disabled={a.busy} onClick={() => a.run(async () => { await post(`/api/me/work/${personId}/rate/accept`, { version: rate.version }); toast('Rate accepted'); onChange(); })}>Accept this rate</button></div>
          </>}
        <ErrorNote error={a.error} />
      </>}
    </section>
  );
}

const blankDay = () => ({ workDate: new Date().toISOString().slice(0, 10), call: '', meal1Out: '', meal1In: '', meal2Out: '', meal2In: '', wrap: '', kitUsed: false, note: '', secondMeal: false });
const cardToForm = (c) => ({ workDate: c.workDate, call: toHHMM(c.call), meal1Out: toHHMM(c.meal1Out), meal1In: toHHMM(c.meal1In), meal2Out: toHHMM(c.meal2Out), meal2In: toHHMM(c.meal2In),
  wrap: toHHMM(c.wrap), kitUsed: c.kitUsed, note: c.note, secondMeal: c.meal2Out !== null });

function DayForm({ personId, data, editing, onDone, onCancel }) {
  const [f, setF] = useState(editing ? cardToForm(editing) : blankDay());
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const a = useAction();
  const toast = useToast();
  const clock = (k) => (f[k] ? parseClock(f[k]) : null);
  const ready = f.call && f.wrap;
  const calc = ready ? computeDay({ call: clock('call'), meal1Out: clock('meal1Out'), meal1In: clock('meal1In'), meal2Out: f.secondMeal ? clock('meal2Out') : null, meal2In: f.secondMeal ? clock('meal2In') : null, wrap: clock('wrap') }, data.rules) : null;
  const pay = calc && !calc.error && data.rate ? payForDay(calc, data.rate, data.rules, f.kitUsed) : null;
  const send = (submit) => a.run(async () => {
    const body = { ...f, meal2Out: f.secondMeal ? f.meal2Out : '', meal2In: f.secondMeal ? f.meal2In : '', submit };
    if (editing) await patch(`/api/me/work/${personId}/timecards/${editing.id}`, body); else await post(`/api/me/work/${personId}/timecards`, body);
    toast(submit ? 'Sent for approval' : 'Saved as a draft'); onDone();
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(true); }} style={{ marginTop: 10 }}>
      {editing?.status === 'rejected' && editing.rejectReason && <p className="flag"><b>Sent back:</b> {editing.rejectReason}</p>}
      <div className="m-grid3">
        <div className="field"><label>Day worked</label><input type="date" required value={f.workDate} onChange={set('workDate')} /></div>
        <div className="field"><label>Call time</label><input type="time" required value={f.call} onChange={set('call')} /></div>
        <div className="field"><label>Wrap time</label><input type="time" required value={f.wrap} onChange={set('wrap')} /></div>
        <div className="field"><label>Meal break out</label><input type="time" value={f.meal1Out} onChange={set('meal1Out')} /></div>
        <div className="field"><label>Back in</label><input type="time" value={f.meal1In} onChange={set('meal1In')} /></div>
        <div className="field" style={{ alignContent: 'end' }}><label className="m-check" style={{ marginTop: 0 }}><input className="chk" type="checkbox" checked={f.secondMeal} onChange={(e) => setF({ ...f, secondMeal: e.target.checked })} /> Second meal</label></div>
        {f.secondMeal && <>
          <div className="field"><label>Second meal out</label><input type="time" value={f.meal2Out} onChange={set('meal2Out')} /></div>
          <div className="field"><label>Back in</label><input type="time" value={f.meal2In} onChange={set('meal2In')} /></div>
        </>}
      </div>
      <p className="muted m-small" style={{ marginTop: 6 }}>Wrapped after midnight? Just enter the wrap time; we count it as the next morning.</p>
      <label className="m-check"><input className="chk" type="checkbox" checked={f.kitUsed} onChange={(e) => setF({ ...f, kitUsed: e.target.checked })} /> I used my own kit or gear today</label>
      <div className="field"><label>Note (optional)</label><input type="text" value={f.note} onChange={set('note')} placeholder="Company move to second location" /></div>
      {calc?.error && <p className="note" style={{ marginTop: 12 }}>{calc.error}</p>}
      {calc && !calc.error && <div className="m-preview">
        <div><b>{hrs(calc.workedMin)}</b><span>Worked</span></div>
        <div><b>{hrs(calc.ot15Min)}</b><span>Time and a half</span></div>
        <div><b>{hrs(calc.ot2Min)}</b><span>Double time</span></div>
        <div><b>{calc.mealPenalties}</b><span>Meal penalties</span></div>
        {pay && <div><b>{money(pay.grossCents)}</b><span>Estimated pay</span></div>}
      </div>}
      {pay?.notes?.length > 0 && <p className="muted m-small" style={{ marginTop: 6 }}>{pay.notes.join('. ')}.</p>}
      <div className="row">
        <button className="btn gold" disabled={a.busy}>Send for approval</button>
        <button className="btn" type="button" disabled={a.busy} onClick={() => send(false)}>Save draft</button>
        {onCancel && <button className="btn ghost" type="button" onClick={onCancel}>Cancel</button>}
      </div>
      <ErrorNote error={a.error} />
    </form>
  );
}

function MyTimecards({ personId, data, onChange }) {
  const [mode, setMode] = useState(null); // null | 'new' | card
  const a = useAction();
  const toast = useToast();
  const cards = data.timecards || [];
  const showPay = Boolean(data.modules.rates && data.rate);
  return (
    <section className="panel panel-b" style={{ marginTop: 16 }}>
      <div className="row" style={{ marginTop: 0, alignItems: 'center', justifyContent: 'space-between' }}>
        <h3>Your timecards</h3>
        {data.signed && !mode && <button className="btn gold sm" type="button" onClick={() => setMode('new')}>+ Add a day</button>}
      </div>
      {!data.signed && <p className="muted" style={{ marginTop: 6 }}>You can enter your hours once your agreement is signed.</p>}
      {data.signed && <p className="muted m-small" style={{ marginTop: 6 }}>Overtime starts after {hrs(data.rules.ot1AfterMin)} and double time after {hrs(data.rules.ot2AfterMin)} of work in a day. Pay shown here is an estimate; the production's payroll does the real math.</p>}
      {mode && <DayForm key={mode === 'new' ? 'new' : mode.id} personId={personId} data={data} editing={mode === 'new' ? null : mode} onCancel={() => setMode(null)} onDone={() => { setMode(null); onChange(); }} />}
      {cards.length > 0 && <div className="tscroll" style={{ marginTop: 12 }}><table>
        <thead><tr><th>Day</th><th>Hours</th><th className="m-num">Worked</th><th className="m-num">OT</th>{showPay && <th className="m-num">Est. pay</th>}<th>Status</th><th /></tr></thead>
        <tbody>{cards.map((c) => (
          <tr key={c.id}>
            <td>{fmtDate(c.workDate)}</td>
            <td className="mono m-small">{clockLabel(c.call)} to {clockLabel(c.wrap)}{c.hours?.mealPenalties ? <div><Pill tone="warn">{c.hours.mealPenalties} meal penalt{c.hours.mealPenalties === 1 ? 'y' : 'ies'}</Pill></div> : null}</td>
            <td className="m-num">{c.hours ? hrs(c.hours.workedMin) : '—'}</td>
            <td className="m-num">{c.hours ? hrs(c.hours.ot15Min + c.hours.ot2Min) : '—'}</td>
            {showPay && <td className="m-num">{money(c.pay?.grossCents)}</td>}
            <td><StatusPill map={CARD_STATUS} status={c.status} />{c.status === 'rejected' && c.rejectReason && <div className="muted m-small">{c.rejectReason}</div>}</td>
            <td><div className="m-actions">
              {['draft', 'submitted', 'rejected'].includes(c.status) && <button className="btn ghost sm" type="button" onClick={() => setMode(c)}>{c.status === 'rejected' ? 'Fix' : 'Edit'}</button>}
              {['draft', 'rejected'].includes(c.status) && <button className="ic" type="button" disabled={a.busy} onClick={() => { if (window.confirm('Delete this timecard?')) a.run(async () => { await del(`/api/me/work/${personId}/timecards/${c.id}`); toast('Deleted'); onChange(); }); }}>Delete</button>}
            </div></td>
          </tr>
        ))}</tbody>
      </table></div>}
      {data.signed && !cards.length && !mode && <p className="muted" style={{ marginTop: 10 }}>No days entered yet.</p>}
      <ErrorNote error={a.error} />
    </section>
  );
}

function MyExpenses({ personId, data, onChange }) {
  const [mode, setMode] = useState(null); // null | 'new' | expense
  const toast = useToast();
  const list = data.expenses || [];
  const blank = { spentOn: new Date().toISOString().slice(0, 10), vendor: '', amount: '', category: 'Other', budgetLineId: '', paidWith: data.pettyCash ? 'petty_cash' : 'own_money', holder: '',
    receiptUrl: '', noReceipt: false, noReceiptReason: '', tags: '', description: '' };
  return (
    <section className="panel panel-b" style={{ marginTop: 16 }}>
      <div className="row" style={{ marginTop: 0, alignItems: 'center', justifyContent: 'space-between' }}>
        <h3>Your expenses</h3>
        {data.signed && !mode && <button className="btn gold sm" type="button" onClick={() => setMode('new')}>+ Add an expense</button>}
      </div>
      {!data.signed && <p className="muted" style={{ marginTop: 6 }}>You can send expenses once your agreement is signed.</p>}
      {data.pettyCash && <p className="note" style={{ marginTop: 10 }}>Petty cash you're holding: <b>{money(data.pettyCash.balanceCents)}</b>
        {data.pettyCash.pendingCents ? ` (${money(data.pettyCash.pendingCents)} waiting for approval)` : ''}</p>}
      {mode && <div style={{ marginTop: 10 }}>
        {mode !== 'new' && mode.status === 'rejected' && mode.rejectReason && <p className="flag"><b>Sent back:</b> {mode.rejectReason}</p>}
        <ExpenseForm key={mode === 'new' ? 'new' : mode.id} initial={mode === 'new' ? blank : expenseToForm(mode)} categories={data.categories} fixedHolderLabel="the petty cash you're holding"
          onSubmit={async (body) => {
            if (mode === 'new') await post(`/api/me/work/${personId}/expenses`, body); else await patch(`/api/me/work/${personId}/expenses/${mode.id}`, body);
            toast('Sent for approval'); setMode(null); onChange();
          }} />
        <div className="row"><button className="btn ghost sm" type="button" onClick={() => setMode(null)}>Cancel</button></div>
      </div>}
      {list.length > 0 && <div className="tscroll" style={{ marginTop: 12 }}><table>
        <thead><tr><th>Date</th><th>Where</th><th className="m-num">Amount</th><th>Paid with</th><th>Receipt</th><th>Status</th><th /></tr></thead>
        <tbody>{list.map((e) => (
          <tr key={e.id}>
            <td>{fmtDate(e.spentOn)}</td>
            <td><b>{e.vendor}</b><div className="muted m-small">{e.category}</div></td>
            <td className="m-num">{money(e.amountCents)}</td>
            <td className="m-small">{PAID_WITH.find(([k]) => k === e.paidWith)?.[1].replace(' (pay me back)', '')}</td>
            <td><Receipt e={e} /></td>
            <td><StatusPill map={EXPENSE_STATUS} status={e.status} />{e.status === 'rejected' && e.rejectReason && <div className="muted m-small">{e.rejectReason}</div>}</td>
            <td>{['submitted', 'rejected'].includes(e.status) && <button className="btn ghost sm" type="button" onClick={() => setMode(e)}>{e.status === 'rejected' ? 'Fix and resend' : 'Edit'}</button>}</td>
          </tr>
        ))}</tbody>
      </table></div>}
      {data.signed && !list.length && !mode && <p className="muted" style={{ marginTop: 10 }}>No expenses yet.</p>}
    </section>
  );
}
