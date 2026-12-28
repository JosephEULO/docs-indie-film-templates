// What goes into DaVinci Resolve (module 'footage'): a script that sets the project up the way an assistant editor would, the first cut as
// an XML any editor opens, and the list of clips. Everything is written on the filmmaker's own computer and opened by them.
//
// Checked Dec 28, 2026, in Blackmagic's scripting README and one hands-on test of the free edition: since 21.1 the free edition runs only
// Lua from Workspace > Scripts, and a script there can't read files, open windows or print. So everything it needs is written inside it,
// the folders included, and it reports back with the name of a bin. The Studio edition runs the same file.
import { nameOf } from './slate.js';
import { rateWord } from './footage.js';

const NEWLINE = /[\u0000-\u001f]/g;
/** A Lua string. Bytes outside plain letters go in as numbers, so any language's file names survive. */
export const lua = (v) => `"${[...new TextEncoder().encode(String(v ?? ''))].map((b) => (b === 34 || b === 92 ? `\\${String.fromCharCode(b)}` : b < 32 || b > 126 ? `\\${String(b).padStart(3, '0')}` : String.fromCharCode(b))).join('')}"`;
export const xml = (v) => String(v ?? '').replace(NEWLINE, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Where a clip is on the computer that edits: the card's folder there, then its own path, with that computer's slashes. */
export function whereIs(root, path) { const win = /^[a-z]:|\\/i.test(root); const s = win ? '\\' : '/'; return `${root.replace(/[\\/]+$/, '')}${s}${path.split(/[\\/]/).join(s)}`; }
export const fullPath = (root) => /^(\/|[a-z]:[\\/]|\\\\)/i.test(root);
/** "file://localhost/Volumes/STATIC%20A/A001/C0001.MP4" */
export const urlOf = (p) => { const s = p.replace(/\\/g, '/'); return `file://localhost${s.startsWith('/') ? '' : '/'}${s.split('/').map((x, i) => (i === 0 && /^[a-z]:$/i.test(x) ? x : encodeURIComponent(x))).join('/')}`; };
const frames = (secs, fps) => Math.round(secs * fps); const day = (c) => (c.t?.day && c.dayOf ? c.dayOf : c.cardOf.on ? c.cardOf.on : 'No date'); const binOf = (c) => (c.kind === 'sound' ? ['Sound', c.cardOf.name] : ['Footage', day(c), `${c.cam ? `${c.cam} camera ` : ''}${c.cardOf.name}`]);
const said = (c) => [c.takeNote, c.note].filter(Boolean).join('. ');

/** The words a clip can be found by in DaVinci: who's in it, where, and the scene. */
export const keywords = (c) => [...c.who, c.place, c.scene && `Scene ${c.scene}`].filter(Boolean).map((w) => String(w).replace(/,/g, ' ')).join(',');
export const TRACKS = ['Dialogue', 'Dialogue 2', 'Added dialogue', 'Effects', 'Foley', 'Room and place', 'Music', 'Music 2'];

/** The whole script. `first` is the assembly from footage.js, `name` is the film's, and `setup` its frame rate and size. */
export function luaScript({ name, first, setup, on }) {
  const have = first.list.filter((c) => fullPath(c.cardOf.root)); const n = new Map(have.map((c, i) => [c.id, i + 1])); const out = new Map(first.out.map((c) => [c.id, c.why])); const [w, h] = setup.size.split('x');
  const clip = (c) => `{p=${lua(whereIs(c.cardOf.root, c.path))},b={${binOf(c).map(lua).join(',')}},n=${lua(c.name)},sc=${lua(c.scene)},sh=${lua(c.slated)},tk=${lua(c.take || '')},good=${c.mark === 'good'},cam=${lua(c.cam)},roll=${lua(c.cardOf.name)},key=${lua(keywords(c))},say=${lua([out.get(c.id), said(c)].filter(Boolean).join('. '))},out=${out.has(c.id)}}`;
  const pairs = []; for (const v of have.filter((c) => c.kind === 'video' && c.takeId)) { const s = have.filter((c) => c.kind === 'sound' && c.takeId === v.takeId); if (s.length) pairs.push(`{${[v, ...s].map((c) => n.get(c.id)).join(',')}}`); }
  let last = null; const cut = first.cut.filter((c) => n.has(c.id)).map((c) => { const fps = c.fps || setup.fps; const mark = c.scene !== last ? `,m=${lua(`Scene ${c.scene}`)}` : ''; last = c.scene; const to = Math.max(1, frames(c.to, fps) - 1); return `{i=${n.get(c.id)},a=${Math.min(frames(c.from, fps), to)},z=${to},s=${Math.round((c.to - c.from) * 1000) / 1000}${mark}}`; });
  return `-- ${String(name).replace(NEWLINE, ' ')}: sets up this film in DaVinci Resolve. Made ${on} by the indie film collective production app.
--
-- How to use it
--   1. In DaVinci Resolve, open the Workspace menu, then Scripts, then Open Scripts Folder. Put this file in the Utility folder.
--   2. Close DaVinci Resolve and open it again.
--   3. Open the Workspace menu, then Scripts, and pick this film.
--
-- What it does: opens the film's project, or makes it with the right frame rate, makes a bin for every day and card, brings in the footage,
-- names each clip after its slate, tags who's in it and where it was shot, matches the sound, and lays out the first cut.
-- It never moves, renames or deletes a file on your drive. You can run it again after the next shoot day, and it only adds what's new.

local FILM = ${lua(name)}
local FPS, WIDTH, HEIGHT = ${lua(rateWord(setup.fps))}, ${lua(w)}, ${lua(h)}
local TRACKS = {${TRACKS.map(lua).join(', ')}}
local CLIPS = {
${have.map(clip).join(',\n')}
}
local SYNC = {${pairs.join(',')}}
local CUT = {
${cut.join(',\n')}
}

local function try(f, ...) local ok, r = pcall(f, ...); if ok then return r end end
local r = resolve or (Resolve and Resolve()) or (app and app.GetResolve and app:GetResolve())
if not r then return end
local pm = r:GetProjectManager()
local open = pm:GetCurrentProject()
local project = open and open:GetName() == FILM and open or nil
if not project then project = pm:LoadProject(FILM) end
if not project then
  project = pm:CreateProject(FILM)
  if not project then return end
  -- DaVinci fixes the frame rate at the first clip, so this comes before anything else.
  try(project.SetSetting, project, "timelineFrameRate", FPS)
  try(project.SetSetting, project, "timelinePlaybackFrameRate", FPS)
  try(project.SetSetting, project, "timelineResolutionWidth", WIDTH)
  try(project.SetSetting, project, "timelineResolutionHeight", HEIGHT)
  try(project.SetSetting, project, "timelineSampleRate", "48000")
end
local pool = project:GetMediaPool()
local root = pool:GetRootFolder()

local function bin(parent, name)
  for _, f in pairs(parent:GetSubFolderList() or {}) do if f:GetName() == name then return f end end
  return pool:AddSubFolder(parent, name)
end
local function plain(p) return (string.gsub(tostring(p or ""), "\\\\", "/")) end

-- What's in the project already, so running this again never brings a clip in twice.
local have = {}
local function look(folder)
  for _, item in pairs(folder:GetClipList() or {}) do
    local p = try(item.GetClipProperty, item, "File Path"); if p and p ~= "" then have[plain(p)] = item end
  end
  for _, f in pairs(folder:GetSubFolderList() or {}) do look(f) end
end
look(root)

local items, came, lost = {}, 0, 0
for i, c in ipairs(CLIPS) do
  local item = have[plain(c.p)]
  if not item then
    local at = root; for _, b in ipairs(c.b) do at = bin(at, b) or at end
    pool:SetCurrentFolder(at)
    local got = try(pool.ImportMedia, pool, {c.p}); item = got and got[1]
    if item then
      came = came + 1; have[plain(c.p)] = item
      if c.n ~= "" and not try(item.SetName, item, c.n) then try(item.SetClipProperty, item, "Clip Name", c.n) end
      local function tag(k, v) if v and v ~= "" then try(item.SetMetadata, item, k, v) end end
      tag("Scene", c.sc); tag("Shot", c.sh); tag("Take", c.tk); tag("Camera #", c.cam); tag("Roll Card #", c.roll); tag("Keywords", c.key); tag("Comments", c.say)
      if c.good then tag("Good Take", "1"); try(item.SetClipColor, item, "Green") end
      if c.out then try(item.SetClipColor, item, "Brown") end
    else lost = lost + 1 end
  end
  items[i] = item
end

-- Sound recorded on its own is matched to its picture by listening to both.
for _, group in ipairs(SYNC) do
  local set, all = {}, true
  for _, i in ipairs(group) do if items[i] then set[#set + 1] = items[i] else all = false end end
  if all and came > 0 then
    try(pool.AutoSyncAudio, pool, set, { [r.AUDIO_SYNC_MODE or "syncMode"] = r.AUDIO_SYNC_WAVEFORM, [r.AUDIO_SYNC_RETAIN_EMBEDDED_AUDIO or "keepAudio"] = true, [r.AUDIO_SYNC_RETAIN_VIDEO_METADATA or "keepData"] = true })
  end
end

-- The first cut: every solid take, in the order of the script. A new one each time, so nothing you've changed is written over.
local cuts = bin(root, "Cuts"); pool:SetCurrentFolder(cuts)
local n = 1
for _, item in pairs(cuts:GetClipList() or {}) do if string.find(item:GetName() or "", "^Assembly %d+") then n = n + 1 end end
local list, marks, at = {}, {}, 0
for _, c in ipairs(CUT) do
  if items[c.i] then
    if c.m then marks[#marks + 1] = { at, c.m } end
    list[#list + 1] = { mediaPoolItem = items[c.i], startFrame = c.a, endFrame = c.z }
    at = at + math.floor(c.s * tonumber(FPS) + 0.5)
  end
end
if #list > 0 then
  local tl = pool:CreateEmptyTimeline("Assembly " .. n)
  if tl then
    project:SetCurrentTimeline(tl)
    pool:AppendToTimeline(list)
    for i, name in ipairs(TRACKS) do
      if (tl:GetTrackCount("audio") or 0) < i then try(tl.AddTrack, tl, "audio", "stereo") end
      try(tl.SetTrackName, tl, "audio", i, name)
    end
    try(tl.SetTrackName, tl, "video", 1, "Picture"); try(tl.AddTrack, tl, "video"); try(tl.SetTrackName, tl, "video", 2, "Effects"); try(tl.AddTrack, tl, "video"); try(tl.SetTrackName, tl, "video", 3, "Titles")
    for _, m in ipairs(marks) do try(tl.AddMarker, tl, m[1], "Blue", m[2], "", 1) end
  end
end

-- A script can't show a message in the free edition, so the answer is the name of a bin.
for _, f in pairs(root:GetSubFolderList() or {}) do if string.find(f:GetName() or "", "^Read me: ") then try(pool.DeleteFolders, pool, { f }) end end
pool:AddSubFolder(root, "Read me: " .. came .. " new" .. (lost > 0 and (", " .. lost .. " not found on this computer") or ", nothing missing"))
pool:SetCurrentFolder(root)
try(pm.SaveProject, pm)
`;
}

/** The first cut as Final Cut Pro 7 XML, which DaVinci Resolve, Premiere Pro and most editors open. */
export function cutXml({ name, first, setup }) {
  const whole = Math.round(setup.fps); const ntsc = Math.abs(whole - setup.fps) > 0.001; const rate = `<rate><timebase>${whole}</timebase><ntsc>${ntsc ? 'TRUE' : 'FALSE'}</ntsc></rate>`; const [w, h] = setup.size.split('x'); let at = 0; const video = []; const audio = []; const marks = []; let last = null; const F = (s) => frames(s, setup.fps);
  first.cut.forEach((c, i) => {
    const len = Math.max(1, F(c.to - c.from)); const a = F(c.from); const title = xml(c.name || c.file); const v = `clip-${i + 1}`; const u = `sound-${i + 1}`; const id = `file-${i + 1}`; const where = fullPath(c.cardOf.root) ? urlOf(whereIs(c.cardOf.root, c.path)) : urlOf(`/${c.path}`); const loud = c.audio !== 0; const ch = Math.max(1, c.audio > 0 ? c.audio : 2);
    const file = `<file id="${id}"><name>${xml(c.file)}</name><pathurl>${xml(where)}</pathurl>${rate}<duration>${F(c.secs)}</duration><media><video><samplecharacteristics><width>${c.w || w}</width><height>${c.h || h}</height></samplecharacteristics></video>${loud ? `<audio><channelcount>${ch}</channelcount></audio>` : ''}</media></file>`; const span = `${rate}<start>${at}</start><end>${at + len}</end><in>${a}</in><out>${a + len}</out>`;
    const link = loud ? `<link><linkclipref>${v}</linkclipref><mediatype>video</mediatype><trackindex>1</trackindex><clipindex>${i + 1}</clipindex></link><link><linkclipref>${u}</linkclipref><mediatype>audio</mediatype><trackindex>1</trackindex><clipindex>${audio.length + 1}</clipindex></link>` : '';
    video.push(`<clipitem id="${v}"><name>${title}</name><duration>${F(c.secs)}</duration>${span}${file}<logginginfo><scene>${xml(c.scene)}</scene><shottake>${xml(c.slated ? `${c.slated} take ${c.take}` : '')}</shottake><lognote>${xml(said(c))}</lognote><good>${c.mark === 'good' ? 'TRUE' : 'FALSE'}</good></logginginfo>${link}</clipitem>`);
    if (loud) audio.push(`<clipitem id="${u}"><name>${title}</name><duration>${F(c.secs)}</duration>${span}<file id="${id}"/><sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>${link}</clipitem>`);
    if (c.scene !== last) { marks.push(`<marker><name>${xml(`Scene ${c.scene}`)}</name><comment></comment><in>${at}</in><out>-1</out></marker>`); last = c.scene; } at += len;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="5"><sequence id="assembly"><name>${xml(`${name} assembly`)}</name><duration>${at}</duration>${rate}${marks.join('')}<media><video><format><samplecharacteristics>${rate}<width>${w}</width><height>${h}</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format><track>${video.join('')}</track></video><audio><numOutputChannels>2</numOutputChannels><format><samplecharacteristics><depth>24</depth><samplerate>48000</samplerate></samplecharacteristics></format><track>${audio.join('')}</track></audio></media></sequence></xmeml>\n`;
}

const cell = (v) => { const s = String(v ?? ''); const t = /^[=+@-]/.test(s) ? `'${s}` : s; return /[",\n]/.test(t) || t !== s ? `"${t.replace(/"/g, '""')}"` : t; };
/** Every clip as a spreadsheet: what it was called, what it's called now, and everything known about it. */
export function clipsCsv(first) {
  const out = new Map(first.out.map((c) => [c.id, c.why])); const cut = new Set(first.cut.map((c) => c.id));
  return [['File', 'Name in the edit', 'Card', 'Scene', 'Shot', 'Take', 'Camera', 'In it', 'Place', 'Good', 'In the first cut', 'Why not', 'Seconds', 'Frames a second', 'Size', 'Note', 'Shot at', 'Folder'],
    ...first.list.map((c) => [c.file, c.name, c.cardOf.name, c.scene, c.t ? nameOf(c.t) : '', c.take || '', c.cam, c.who.join('; '), c.place, c.mark === 'good' ? 'Yes' : c.mark === 'no' ? 'No' : '', c.kind === 'sound' ? '' : cut.has(c.id) ? 'Yes' : 'No', out.get(c.id) ?? '', c.secs || '', c.fps || '', c.w ? `${c.w}x${c.h}` : '', said(c), c.madeAt, c.cardOf.root])].map((r) => r.map(cell).join(',')).join('\r\n');
}

/** What to say to an assistant that's connected to DaVinci Resolve Studio (File > Setup AI Assistants), with the list of clips beside it. */
export const forAssistant = ({ name, setup, first }) => `Set up my film "${name}" in DaVinci Resolve, the way an assistant editor would. I've attached a spreadsheet of every clip.

1. Open the project "${name}", or make it at ${rateWord(setup.fps)} frames a second, ${setup.size.replace('x', ' by ')}, with 48 kHz sound. Set the frame rate before you bring anything in.
2. Bring in every file in the spreadsheet from its folder. Make a bin for each day, and one inside it for each card. Put sound in a bin of its own.
3. Give each clip its "Name in the edit" as its clip name. Don't rename, move or delete the files on the drive.
4. Fill in scene, shot, take and camera, and put who's in it and the place in the keywords.
5. Match the separate sound to its picture by waveform.
6. Make a timeline called "Assembly" with every clip marked "Yes" under "In the first cut", in the order of the spreadsheet's scenes and shots, with a marker where each scene starts. It should come to ${first.cut.length} clips.
7. Leave out the ones marked "No", and keep them in their bins.
8. Name the sound tracks: ${TRACKS.join(', ')}.

Tell me what you couldn't find.`;
export const fileName = (name, end) => `${String(name).replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) || 'Film'}${end}`;
