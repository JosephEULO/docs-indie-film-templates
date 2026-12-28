// Talk instead of typing. In a browser this is the browser's own speech recognition. On a phone or tablet the keyboard already has a
// microphone that types into any box, so there is no second one here and nothing extra to allow.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';
import { f } from '../theme';
import { Icon } from './icons';
import { T } from './ui';

const Speech = Platform.OS === 'web' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
const NOT_NOW = 'Talking isn\'t working in this browser. You can type instead.';
export default function Talk({ onText, disabled, color, line }) {
  const [on, setOn] = useState(false); const [said, say] = useState(''); const rec = useRef(null); const send = useRef(onText); send.current = onText;
  useEffect(() => () => rec.current?.abort(), []);
  if (!Speech) return null;
  const press = () => {
    if (on) { rec.current?.stop(); return; }
    const r = new Speech(); r.continuous = true; r.interimResults = false; r.lang = navigator.language || 'en-US';
    r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) send.current(e.results[i][0].transcript.trim()); };
    r.onerror = (e) => { if (!['aborted', 'no-speech'].includes(e.error)) say(e.error === 'not-allowed' ? 'Allow the microphone in your browser to talk.' : NOT_NOW); };
    r.onend = () => setOn(false); rec.current = r; say('');
    try { r.start(); setOn(true); } catch { say(NOT_NOW); }
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: on, disabled: Boolean(disabled) }} aria-pressed={on} disabled={disabled} onPress={press} style={[s.mic, { borderColor: on ? '#a3231b' : line ?? color }, on && { backgroundColor: '#a3231b' }, disabled && { opacity: 0.5 }]}>
        <Icon name="mic" size={16} color={on ? '#fff' : color} /><Text style={[s.text, { color: on ? '#fff' : color }]}>{on ? 'Stop' : 'Talk'}</Text>
      </Pressable>
      {said ? <T kind="small" accessibilityRole="alert" color={color} style={{ flexShrink: 1 }}>{said}</T> : null}
    </>
  );
}
const s = StyleSheet.create({ mic: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 44, paddingHorizontal: 14, borderRadius: 5, borderWidth: 1 }, text: { fontFamily: f.bold, fontSize: 13.5 } });
