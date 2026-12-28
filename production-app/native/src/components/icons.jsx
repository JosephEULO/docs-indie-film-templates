// The page icons are the ones drawn for the web version; the toolbar ones were drawn here to match. None come from another app.
import Svg, { Circle, Path, Rect } from 'react-native-svg';

const SHAPES = {
  story: [<Path key="a" d="M4 4h16v11l-5 5H4z" />, <Path key="b" d="M20 15h-5v5M8 9h8M8 13h4" />],
  prep: [<Rect key="a" x="4" y="3.5" width="16" height="17" rx="1.5" />, <Path key="b" d="M4 8h16M4 12.5h16M4 17h16M9 3.5v17" />],
  shoot: [<Path key="a" d="M3.5 10.5h17v9h-17zM3.8 10.3 3 6.6l16.6-3.4.8 3.6z" />, <Path key="b" d="m8 5.6 2.4 3.2M13 4.6l2.4 3.2" />],
  post: [<Path key="a" d="M3 8h7v8H3zM14 8h7v8h-7z" />, <Path key="b" d="M12 4v16" strokeDasharray="2.2 2.2" />],
  delivery: [<Circle key="a" cx="12" cy="12" r="8.5" />, <Circle key="b" cx="12" cy="12" r="1.6" />, <Circle key="c" cx="12" cy="7.2" r="1.5" />, <Circle key="d" cx="16.2" cy="14.4" r="1.5" />, <Circle key="e" cx="7.8" cy="14.4" r="1.5" />],
  left: [<Rect key="a" x="3.5" y="5" width="17" height="14" rx="1.5" />, <Path key="b" d="M9 5v14M5.6 8.5h1.4M5.6 11.5h1.4" />],
  right: [<Rect key="a" x="3.5" y="5" width="17" height="14" rx="1.5" />, <Path key="b" d="M15 5v14M17 8.5h1.4M17 11.5h1.4" />],
  schedule: [<Path key="a" d="M3.5 7h8v3.5h-8zM8 13.5h12.5V17H8z" />, <Path key="b" d="M14.5 4v16" />],
  team: [<Circle key="a" cx="9" cy="8.5" r="3" />, <Path key="b" d="M3.5 19c0-3.4 2.3-5.5 5.5-5.5s5.5 2.1 5.5 5.5M15.5 5.8a3 3 0 0 1 0 5.4M17 14c2.2.6 3.5 2.4 3.5 5" />],
  ideas: [<Path key="a" d="M4 4.5h11v11H4z" />, <Path key="b" d="M8.5 15.5v4H20v-11h-5M4 10h11M9.5 4.5v11" />],
  guide: [<Path key="a" d="M4 5h16v11.5h-8L7.5 20v-3.5H4z" />, <Path key="b" d="M8 9h8M8 12.5h5" />],
  mic: [<Rect key="a" x="9" y="3" width="6" height="11" rx="3" />, <Path key="b" d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />],
  card: [<Rect key="a" x="3.5" y="5.5" width="17" height="13" rx="1.5" />, <Circle key="b" cx="8.5" cy="10.6" r="1.9" />, <Path key="c" d="M5.8 15.6c.3-1.6 1.3-2.4 2.7-2.4s2.4.8 2.7 2.4M14 10h4M14 13.5h4" />],
  pin: [<Path key="a" d="M12 21c-4.4-4.3-6.6-7.8-6.6-10.9a6.6 6.6 0 0 1 13.2 0c0 3.1-2.2 6.6-6.6 10.9z" />, <Circle key="b" cx="12" cy="10" r="2.3" />],
  activity: [<Path key="a" d="M9.5 6h10M9.5 12h10M9.5 18h6" />, <Circle key="b" cx="5" cy="6" r="1.2" />, <Circle key="c" cx="5" cy="12" r="1.2" />, <Circle key="d" cx="5" cy="18" r="1.2" />],
  flag: [<Path key="a" d="M5.5 21V4M5.5 4.8h12.2l-2.6 4 2.6 4H5.5" />],
  clock: [<Circle key="a" cx="12" cy="12" r="8.5" />, <Path key="b" d="M12 7v5.2l3.4 2" />],
  pay: [<Rect key="a" x="3" y="6.5" width="18" height="11" rx="1.5" />, <Circle key="b" cx="12" cy="12" r="2.5" />, <Path key="c" d="M6.3 9.7v4.6M17.7 9.7v4.6" />],
  back: [<Path key="a" d="M14.5 5.5 8 12l6.5 6.5" />],
  close: [<Path key="a" d="m6 6 12 12M18 6 6 18" />],
  plus: [<Path key="a" d="M12 5v14M5 12h14" />],
  done: [<Path key="a" d="m5 12.5 4.5 4.5L19 7" />],
  undo: [<Path key="a" d="M8 5 4 9l4 4" />, <Path key="b" d="M4.5 9H14a5.5 5.5 0 0 1 0 11H9" />],
  redo: [<Path key="a" d="m16 5 4 4-4 4" />, <Path key="b" d="M19.5 9H10a5.5 5.5 0 0 0 0 11h5" />],
  play: [<Path key="a" d="M7.5 5v14l11-7z" />],
  pause: [<Path key="a" d="M8.5 5.5v13M15.5 5.5v13" />],
  home: [<Path key="a" d="M4 11.5 12 4.5l8 7M6.5 10v9.5h11V10" />],
  switches: [<Rect key="a" x="3.5" y="5" width="17" height="6" rx="3" />, <Rect key="b" x="3.5" y="13.5" width="17" height="6" rx="3" />, <Circle key="c" cx="17.3" cy="8" r="1.2" />, <Circle key="d" cx="6.7" cy="16.5" r="1.2" />],
};
export const Icon = ({ name, size = 20, color }) => <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">{SHAPES[name]}</Svg>;
