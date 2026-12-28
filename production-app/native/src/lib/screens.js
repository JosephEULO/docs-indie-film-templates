// Every screen a project can open, and which module switches it on. The ones not built in this app yet say so and open on the web
// version until they move here (see HERE in app/project/[id]/[at].jsx). Same names and same rules as the web app.
export const SCREENS = [
  { id: 'idea', label: 'Idea', module: ['story_dept'] },
  { id: 'plan', label: 'Logline & beats', module: ['story_plan'], needs: ['story_dept'] },
  { id: 'board', label: 'Story board', module: ['story_board'], needs: ['story_dept', 'story_plan'] },
  { id: 'vision', label: 'Vision book', module: ['vision_book'], needs: ['story_dept'] },
  { id: 'editor', label: 'Script Editor', module: ['editor'] },
  { id: 'registry', label: 'Protect & register', module: ['script_registry'] },
  { id: 'cot', label: 'Chain of Title', module: ['cot'] },
  { id: 'business', label: 'Business setup', module: ['biz_setup'] },
  { id: 'script', label: 'Script & Breakdown', module: ['script'] },
  { id: 'schedule', label: 'Schedule', module: ['schedule'], needs: ['script'] },
  { id: 'budgets', label: 'Two budgets', module: ['two_budgets'], producer: true },
  { id: 'shots', label: 'Shot List', module: ['shots'] },
  { id: 'floors', label: 'Floor plans', module: ['floor_plans'], needs: ['script', 'shots'] },
  { id: 'boards', label: 'Storyboards', module: ['storyboards'], needs: ['shots'] },
  { id: 'casting', label: 'Casting', module: ['casting'], editor: true },
  { id: 'union', label: 'Union check', module: ['union_check'], producer: true },
  { id: 'info', label: 'Information page', module: ['info_page'], editor: true },
  { id: 'cast', label: 'Cast & Crew', module: ['cast'] },
  { id: 'ready', label: 'Get ready to shoot', module: ['ready'], editor: true },
  { id: 'calls', label: 'Call Sheets', module: ['calls'] },
  { id: 'slate', label: 'Slate', module: ['slate'], needs: ['shots'], editor: true },
  { id: 'pay', label: 'Rates & Timecards', module: ['rates', 'timecards'] },
  { id: 'expenses', label: 'Expenses', module: ['expenses'] },
  { id: 'budget', label: 'Budget Report', module: ['budget_report'] },
  { id: 'dates', label: 'Dates board', module: ['dates_board'] },
  { id: 'binder', label: 'Production binder', module: ['binder'], producer: true },
];
export const labelOf = (id) => ({ modules: 'Modules', settings: 'Settings & activity' })[id] ?? SCREENS.find((s) => s.id === id)?.label ?? id;

export function openScreens(modules, isProducer, canEdit = true) {
  const on = (m) => modules.find((x) => x.id === m)?.on;
  return [...SCREENS.filter((s) => s.module.some(on) && (s.needs ?? []).every(on) && (isProducer || !s.producer) && (canEdit || !s.editor)).map((s) => s.id), 'modules', ...(isProducer ? ['settings'] : [])];
}

/** One plain line on what each screen is for. */
export const ABOUT = {
  idea: 'The idea this project grew from, and what you wrote down first.',
  plan: 'What kind of story it is, the logline, the premise and the beats you write toward.',
  board: 'The beats as cards on a board, the timeline under it, and a page for each character.',
  vision: 'What the film should look and feel like, with a look for every scene.',
  editor: 'Write and format the screenplay, and bring one in from other script apps.',
  registry: 'A table read, a dated certificate, a time stamp and the US copyright form.',
  cot: 'Every agreement the film needs, what\'s missing, and what to fix.',
  business: 'The company, its tax number, the project\'s bank account and payroll, step by step.',
  script: 'Scenes, characters and everything each scene needs.',
  schedule: 'Which scenes you shoot on which day, and who works when.',
  budgets: 'What the film costs at full price, and what it costs you.',
  shots: 'The shots for each scene, grouped by camera setup.',
  floors: 'Each scene from above: where people stand, where the cameras go, and what they see.',
  boards: 'The shots in the order they\'ll be cut, drawn, and played back before you shoot.',
  casting: 'The roles, the pages to read, the notice, and everyone who auditions.',
  union: 'Whether you need an agreement with the actors\' union, which one fits, and what it asks for.',
  info: 'Everyone, every place and every vendor in one spot. Call sheets fill themselves in from here.',
  cast: 'Who\'s in the film, their agreements, and what they\'re owed.',
  ready: 'Crew, rehearsals, places, props, paperwork and food, and what\'s still open before day one.',
  calls: 'Build a call sheet for each day and send it to everyone on it.',
  slate: 'Hold it in front of the camera. It knows the scene, the shot and who\'s in it.',
  pay: 'Rates from the deal memos, and hours worked.',
  expenses: 'Petty cash and receipts.',
  budget: 'What was planned against what was spent.',
  dates: 'Every date the film has, and how long is left.',
  binder: 'The whole project in folders, to take with you as a ZIP.',
};
