// Production business setup: the four steps, the papers and the state facts. The Worker imports this too, so it must
// not import anything that needs a browser. Facts come from the official pages linked beside them, read on CHECKED.
export const CHECKED = '2026-12-27';
export const STATUSES = { todo: 'Not started', doing: 'Filed or sent, waiting', done: 'Done' };

export const STEPS = [
  { id: 'llc', title: 'Form the LLC', existing: 'Gather your company\'s papers', papers: ['certificate', 'agreement'], date: 'Date the state approved it', existingDate: 'Date you checked them' },
  { id: 'ein', title: 'Get the EIN', existing: 'Find your EIN letter', papers: ['ein_letter'], date: 'Date the IRS issued it', existingDate: 'Date you found it' },
  { id: 'bank', title: 'Open the project bank account', papers: ['bank_open'], date: 'Date it opened' },
  { id: 'wrapbook', title: 'Set up Wrapbook', papers: ['wb_form', 'wb_company', 'wb_comp'], date: 'Date it was ready' },
];
export const PAPERS = {
  certificate: 'The state\'s approval of the LLC',
  agreement: 'Operating agreement',
  notice: 'Newspaper notice run and certificate of publication filed',   // only where the state asks for it
  ein_letter: 'EIN confirmation letter from the IRS',
  bank_open: 'The account is open in the company\'s name',
  wb_form: 'Contact form sent to Wrapbook',
  wb_company: 'Wrapbook set the company up and invited you',
  wb_comp: 'This project\'s workers\' compensation application is in',
};
export const LINKS = {
  states: 'https://www.irs.gov/businesses/small-businesses-self-employed/state-government-websites',
  ein: 'https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number',
  wrapbook: 'https://www.wrapbook.com/contact',
  wrapbookCompany: 'https://help.wrapbook.com/docs/about-companies',
  wrapbookComp: 'https://help.wrapbook.com/docs/2-workers-compensation',
};

/** States whose own pages were read. Every other state gets a link to its office, not a guess. */
export const STATE_FACTS = {
  NJ: { facts: ['$100 to file the certificate of formation.', 'An annual report every year, $75.'], url: 'https://www.nj.gov/treasury/revenue/fees.shtml', page: 'New Jersey\'s fee list',
    ein: 'New Jersey\'s registration page puts the EIN before the filing, and the IRS says to file with the state first. Ask the state or your lawyer which order fits you.' },
  NY: { facts: ['$200 to file the articles of organization.', 'Most LLCs publish a notice in two newspapers for six weeks, and the papers charge for it.', 'Then a certificate of publication, $50, filed within 120 days.', 'A written operating agreement is required, within 90 days of filing.'],
    url: 'https://dos.ny.gov/forming-limited-liability-company-new-york', page: 'New York\'s LLC page', noticeDays: 120 },
};
export const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };

/** A company name never needs this many digits, so a pasted Social Security, EIN, card or account number is turned away. */
export const looksLikeNumber = (text) => (String(text ?? '').match(/\p{Nd}/gu) || []).length >= 7;

export const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
export const stepStatus = (setup, id) => setup?.steps?.[id]?.status || 'todo';
/** A step's ticks. Some states add one to a new LLC. */
export const papersFor = (setup, step) => (step.id === 'llc' && setup.companyKind !== 'existing' && STATE_FACTS[setup.state]?.noticeDays ? [...step.papers, 'notice'] : step.papers);
/** The day a new LLC's notice and certificate are due, while they still are. */
export function noticeDue(setup) {
  const days = setup.companyKind !== 'existing' && STATE_FACTS[setup.state]?.noticeDays;
  const at = setup.steps?.llc;
  return days && at?.status === 'done' && at.date && !setup.papers?.notice ? addDays(at.date, days) : null;
}
export const doneCount = (setup) => STEPS.filter((s) => stepStatus(setup, s.id) === 'done').length;
/** The first step that isn't done: the one that opens by itself. */
export const nextStep = (setup) => STEPS.find((s) => stepStatus(setup, s.id) !== 'done')?.id ?? null;
