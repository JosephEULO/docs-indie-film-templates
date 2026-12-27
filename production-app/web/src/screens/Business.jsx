// Production business setup (module 'biz_setup'). When the script is done the app asks whether to prepare it for
// pre-production; a yes opens the LLC, the EIN, the project bank account and Wrapbook, in order. The producer does each one
// on its official site. This screen keeps the step, the date and what is on hand, and has no box for a private number.
import { useState } from 'react';
import './Business.css';
import { get, put, patch } from '../api.js';
import { ErrorNote, Loading, Pill, useAction, useLoad, useToast, fmtDate } from '../ui.jsx';
import { go } from '../App.jsx';
import { STEPS, PAPERS, LINKS, STATES, STATE_FACTS, STATUSES, CHECKED, addDays, stepStatus, doneCount, nextStep } from '../lib/bizSetup.js';

const out = { target: '_blank', rel: 'noreferrer' };
const QUESTION = 'Do you want to prepare this for pre-production?';
const WHAT = 'You\'d set up the film\'s company, its EIN, a project bank account and Wrapbook, and gather the paperwork each one asks for.';

function Question({ busy, onAnswer }) {
  return (
    <section className="ready ask" aria-label="Next step">
      <div><h2>{QUESTION}</h2><p>{WHAT}</p></div>
      <div className="row"><button className="btn gold" type="button" disabled={busy} onClick={() => onAnswer('yes')}>Yes, prepare it</button><button className="btn" type="button" disabled={busy} onClick={() => onAnswer('later')}>Not yet</button></div>
    </section>
  );
}

/** Beside the script: "The script is done", then the question, then where the setup stands. Shows nothing while the module is off. */
export function ScriptDone({ project, modules, reload }) {
  const on = modules.find((m) => m.id === 'biz_setup')?.on;
  const r = useLoad(() => (on ? get(`/api/projects/${project.id}/business`) : Promise.resolve(null)), [project.id, on]);
  const a = useAction();
  if (!on || !r.data) return null;
  const { setup, canEdit, canMark } = r.data;
  const mark = (done) => a.run(async () => { await put(`/api/projects/${project.id}/business/script`, { done }); await r.reload(); });
  const answer = (v) => a.run(async () => { await put(`/api/projects/${project.id}/business/answer`, { answer: v }); if (v === 'yes') { reload?.(); go(`/project/${project.id}/business`); } else await r.reload(); });
  const open = <a className="btn sm" href={`#/project/${project.id}/business`}>Open business setup</a>;
  let body;
  if (!setup.scriptDoneAt) {
    if (!canMark) return null;
    body = <div className="ready"><p>{setup.answer === 'yes' ? 'You\'re back to writing. Business setup keeps its place.' : 'Finished writing? Say so, and pre-production can start.'}</p><div className="row"><button className="btn" type="button" disabled={a.busy} onClick={() => mark(true)}>The script is done</button>{setup.answer === 'yes' && open}</div></div>;
  } else if (setup.answer === '' && canEdit) {
    body = <Question busy={a.busy} onAnswer={answer} />;
  } else {
    body = (
      <div className="ready">
        <p>Script marked done {fmtDate(setup.scriptDoneAt)}{setup.scriptDoneBy ? ` by ${setup.scriptDoneBy}` : ''}. {setup.answer === 'yes' ? `Business setup: ${doneCount(setup)} of ${STEPS.length} steps done.` : canEdit ? 'Pre-production can start whenever you want.' : 'A producer decides when pre-production starts.'}</p>
        <div className="row">{setup.answer === 'yes' ? open : canEdit && <button className="btn gold sm" type="button" disabled={a.busy} onClick={() => answer('yes')}>Prepare for pre-production</button>}
          {canMark && <button className="btn ghost sm" type="button" disabled={a.busy} onClick={() => mark(false)}>Keep writing</button>}</div>
      </div>
    );
  }
  return <>{body}<ErrorNote error={a.error} /></>;
}

export default function Business({ project, reload }) {
  const r = useLoad(() => get(`/api/projects/${project.id}/business`), [project.id]);
  const [fresh, setFresh] = useState(null);
  const a = useAction();
  const toast = useToast();
  if (r.loading) return <Loading />;
  if (r.error) return <ErrorNote error={r.error} />;
  const { setup, canEdit } = fresh || r.data;
  const answer = (v) => a.run(async () => { setFresh(await put(`/api/projects/${project.id}/business/answer`, { answer: v })); if (v === 'yes') reload(); });
  const save = (change, said = 'Saved') => a.run(async () => {
    try { setFresh(await patch(`/api/projects/${project.id}/business`, { ...change, baseVersion: setup.version })); toast(said); }
    catch (e) { if (e.data?.code === 'conflict') setFresh({ ...(fresh || r.data), setup: e.data.setup }); throw e; }
  });
  if (setup.answer !== 'yes') {
    return (
      <>
        {canEdit && setup.scriptDoneAt && setup.answer === '' ? <Question busy={a.busy} onAnswer={answer} /> : (
          <section className="pempty">
            <h2>{setup.scriptDoneAt ? 'Ready when you are' : 'This opens when the script is done'}</h2>
            <p>{WHAT} {canEdit ? 'You can also start now.' : 'A producer on this project starts it.'}</p>
            {canEdit && <div className="row"><button className="btn gold" type="button" disabled={a.busy} onClick={() => answer('yes')}>Prepare for pre-production</button></div>}
          </section>
        )}
        <ErrorNote error={a.error} />
      </>
    );
  }
  return (
    <div className="biz">
      <div>
        <Company setup={setup} canEdit={canEdit} busy={a.busy} save={save} />
        <ErrorNote error={a.error} />
        <Steps setup={setup} canEdit={canEdit} busy={a.busy} save={save} />
      </div>
      <aside className="baside">
        <section className="panel panel-b"><h3>What stays out of the app</h3>
          <p>Social Security numbers, the EIN, bank account numbers and passwords. Type those only on the official site that asks. Here you keep the step, the date and what's on hand.</p></section>
        <section className="panel panel-b"><h3>Check before you file</h3>
          <p>Fees and rules here were read on the official pages on {fmtDate(CHECKED)} and can change. This isn't legal or tax advice, so ask your lawyer or accountant when you're unsure.</p></section>
        {setup.updatedByName && <p style={{ margin: 0 }}>Last changed by {setup.updatedByName}, {fmtDate(setup.updatedAt)}.</p>}
      </aside>
    </div>
  );
}

function Company({ setup, canEdit, busy, save }) {
  const [name, setName] = useState(setup.companyName);
  const pick = (kind) => (
    <label><input type="radio" name="biz-kind" checked={setup.companyKind === kind} disabled={!canEdit || busy} onChange={() => save({ companyKind: kind })} />
      {kind === 'film' ? <span><b>A new LLC for this film</b><span>The film gets a company of its own.</span></span> : <span><b>A company we already have</b><span>The film runs under your production company.</span></span>}</label>
  );
  return (
    <section>
      <fieldset className="kinds"><legend>Which company makes this film?</legend>{pick('film')}{pick('existing')}</fieldset>
      <div className="two-f">
        <div className="field"><label htmlFor="biz-name">Company name</label>
          <input id="biz-name" className="inp" type="text" maxLength={120} value={name} disabled={!canEdit} placeholder={setup.companyKind === 'existing' ? 'Your production company' : 'The name you want, or the one you filed'}
            onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() !== setup.companyName && save({ companyName: name })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></div>
        <div className="field"><label htmlFor="biz-state">State</label>
          <select id="biz-state" className="inp" value={setup.state} disabled={!canEdit || busy} onChange={(e) => save({ state: e.target.value })}>
            <option value="">Pick a state</option>{Object.entries(STATES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      </div>
    </section>
  );
}

function Steps({ setup, canEdit, busy, save }) {
  const next = nextStep(setup);
  const [picked, setPicked] = useState(null);   // null follows the next step; a tap opens any other one early
  const open = picked ?? next;
  const existing = setup.companyKind === 'existing';
  return (
    <ol className="bpath">
      {STEPS.map((s, i) => {
        const at = setup.steps[s.id] || { status: 'todo', date: '' };
        const isOpen = open === s.id;
        const done = at.status === 'done';
        const set = (status, date = at.date) => { save({ step: { id: s.id, status, date } }, status === 'done' ? 'Step done' : 'Saved'); if (status === 'done') setPicked(null); };
        return (
          <li key={s.id} className={`${done ? 'done' : ''}${isOpen ? ' open' : ''}`}>
            <span className="dot" aria-hidden="true">{done ? '✓' : i + 1}</span>
            <button type="button" className="bhead" aria-expanded={isOpen} onClick={() => setPicked(isOpen ? '' : s.id)}>
              <span><b>{(existing && s.existing) || s.title}</b></span>
              {done ? <small>Done{at.date ? ` ${fmtDate(at.date)}` : ''}</small> : at.status === 'doing' ? <Pill tone="info">Waiting</Pill> : s.id === next ? <Pill tone="gold">Next</Pill> : <small>Not started</small>}
            </button>
            {isOpen && (
              <div className="bbody">
                <Guide id={s.id} setup={setup} existing={existing} />
                <div>{s.papers.map((p) => <label key={p} className="tick"><input type="checkbox" checked={Boolean(setup.papers[p])} disabled={!canEdit || busy} onChange={(e) => save({ paper: { id: p, on: e.target.checked } })} />{PAPERS[p]}</label>)}</div>
                <div className="btools">
                  <div className="field"><label htmlFor={`st-${s.id}`}>Where it stands</label>
                    <select id={`st-${s.id}`} className="inp" value={at.status} disabled={!canEdit || busy} onChange={(e) => set(e.target.value)}>{Object.entries(STATUSES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                  {done && <div className="field"><label htmlFor={`dt-${s.id}`}>{(existing && s.existingDate) || s.date}</label><input id={`dt-${s.id}`} type="date" value={at.date || ''} disabled={!canEdit || busy} onChange={(e) => e.target.value && set('done', e.target.value)} /></div>}
                  {canEdit && !done && <button className="btn gold" type="button" disabled={busy} onClick={() => set('done', new Date().toLocaleDateString('en-CA'))}>Mark this step done</button>}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Guide({ id, setup, existing }) {
  const st = STATE_FACTS[setup.state];
  if (id === 'llc') {
    if (existing) return <p>The bank and Wrapbook ask for these. Find the paper your state sent when the company was approved, and your operating agreement. If a yearly report is due, file it first.</p>;
    const llc = setup.steps.llc;
    return (
      <>
        <p>You file on your state's own site, and the state charges the fee.</p>
        {st ? <><ul>{st.facts.map((f) => <li key={f}>{f}</li>)}</ul><p><a href={st.url} {...out}>{st.page}</a></p></>
          : <p>{setup.state ? `This guide doesn't have ${STATES[setup.state]}'s fees yet, so read them on the state's own site.` : 'Pick your state above to see what it asks for.'} The IRS keeps <a href={LINKS.states} {...out}>a list that leads to every state's business site</a>.</p>}
        {st?.noticeDays && stepStatus(setup, 'llc') === 'done' && llc.date && <p className="note" style={{ marginTop: 0 }}>Newspaper notice and certificate: file by {fmtDate(addDays(llc.date, st.noticeDays))}, counted from the date below.</p>}
      </>
    );
  }
  if (id === 'ein') {
    if (existing) return <p>Your company already has one. Find the letter the IRS sent with it, because the bank and Wrapbook ask for it. Keep the number on the letter, not here.</p>;
    return (
      <>
        <p>An EIN is the company's tax ID. It's free on <a href={LINKS.ein} {...out}>the IRS's own page</a>, so skip any site that charges.</p>
        <ul><li>File the LLC with the state first. The IRS says an application can be delayed without it.</li><li>The IRS asks for the Social Security or taxpayer number of the person in charge. Type it there, never here.</li><li>Finish in one sitting. The form closes after 15 quiet minutes and can't be saved.</li><li>Print the confirmation letter at the end.</li></ul>
        {st?.ein && <p className="note" style={{ marginTop: 0 }}>{st.ein}</p>}
      </>
    );
  }
  if (id === 'bank') {
    const bring = ['certificate', 'ein_letter', 'agreement'];
    return (
      <>
        <p>One account for this film keeps its money apart from yours{existing ? ' and from your other films' : ''}. Bring these, and ask your bank for its own list first:</p>
        <ul>{bring.map((p) => <li key={p}>{PAPERS[p]}{setup.papers[p] ? ' (on hand)' : ' (still to find)'}</li>)}<li>Your photo ID</li></ul>
        <p>Ask for a card for each department, so spending sorts itself. Keep the account number with the bank.</p>
      </>
    );
  }
  return (
    <>
      <p>Wrapbook runs payroll for cast and crew. The app never contacts them; you do.</p>
      <ul>
        <li>Fill in <a href={LINKS.wrapbook} {...out}>Wrapbook's contact form</a>. Their team <a href={LINKS.wrapbookCompany} {...out}>sets the company up</a> and invites you.{existing ? ' Already on Wrapbook? Tick the first two.' : ''}</li>
        <li>Create this film as a project there. Its <a href={LINKS.wrapbookComp} {...out}>workers' compensation application</a> goes in when you finish.</li>
      </ul>
    </>
  );
}
