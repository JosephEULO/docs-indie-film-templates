// Which look each scene has (module 'vision_book'), for the screens that only read it: the breakdown and the shot list.
import { parseJson } from './lib.js';
import { moduleOn } from './access.js';

/** Null when the vision book is switched off or has no looks. `scenes` is scene number to look id. */
export async function looksOf(env, projectId) {
  for (const m of ['story_dept', 'vision_book']) if (!(await moduleOn(env, m, projectId))) return null;
  const r = await env.DB.prepare('select v.looks, v.scenes from vision_books v join story_items i on i.id = v.item_id where i.project_id = ?1 and i.archived_at is null order by i.created_at limit 1').bind(projectId).first();
  const looks = parseJson(r?.looks, []).map(({ id, name, feel, colors, light, camera }) => ({ id, name, feel, colors, light, camera })); if (!looks.length) return null;
  return { looks, scenes: Object.fromEntries(parseJson(r.scenes, []).map((s) => [s.id, s.look])) };
}
