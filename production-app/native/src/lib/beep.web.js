// The sound of the slate in a browser: the same tone, made on the spot.
let ctx = null;
export function readyBeep() { try { ctx ??= new (window.AudioContext ?? window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch { ctx = null; } }
export function beep() {
  readyBeep(); if (!ctx) return; const o = ctx.createOscillator(); const g = ctx.createGain(); const t = ctx.currentTime;
  o.frequency.value = 1000; g.gain.setValueAtTime(0.85, t); g.gain.setValueAtTime(0.85, t + 0.11); g.gain.linearRampToValueAtTime(0, t + 0.12); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.13);
}
export function endBeep() { ctx?.close?.().catch(() => {}); ctx = null; }
