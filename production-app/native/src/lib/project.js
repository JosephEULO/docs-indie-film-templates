import { createContext, useContext, useState } from 'react';
export const ProjectCtx = createContext(null);
export const useProject = () => useContext(ProjectCtx);

/** Words typed in a panel and not saved yet. They outlive the panel, so folding a phone or closing it by mistake loses nothing. */
export function useKept({ kept }, spot, start) {
  const [now, set] = useState({ spot, v: kept[spot] ?? start }); const v = now.spot === spot ? now.v : kept[spot] ?? start;
  return [v, (n) => { kept[spot] = n; set({ spot, v: n }); }, () => { delete kept[spot]; set({ spot, v: start }); }];
}
