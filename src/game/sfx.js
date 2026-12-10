// ============================================================================
//  SONS DOS MINIJOGOS — sintetizados com Web Audio (nenhum arquivo de áudio).
//  makeSfx((tone, noise) => ({ pulo: () => tone(...), ... })) devolve os sons
//  + on / toggle() / unlock(). A preferência de som vale para os dois jogos.
// ============================================================================
const SOUND_KEY = 'pm-som';

export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ok */ } },
};

export function makeSfx(build) {
  let ac = null, out = null, on = store.get(SOUND_KEY) !== false;
  const ctx = () => {
    if (!on) return null;
    if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ac = new AC(); out = ac.createGain(); out.gain.value = 0.5; out.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };
  const tone = (f0, f1, dur, type = 'sine', vol = 0.3, delay = 0) => {
    const a = ctx(); if (!a) return; const t0 = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + dur + 0.02);
  };
  const noise = (dur, freq, vol = 0.3) => {
    const a = ctx(); if (!a) return; const t0 = a.currentTime;
    const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(out); s.start(t0);
  };
  const api = {
    get on() { return on; },
    toggle() { on = !on; store.set(SOUND_KEY, on); if (on) ctx(); },
    unlock: () => ctx(),
  };
  return Object.assign(api, build(tone, noise));
}
