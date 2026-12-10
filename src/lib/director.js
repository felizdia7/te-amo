import { clamp } from './frame.js';

// tropeços automáticos durante a corrida (no celular pareciam travamento). Quedas só ao chacoalhar.
export const AUTO_FALLS = true;
export const LEAD = 1.0, TAIL = 1.5, END_TAIL = 4.5, PHOTO_T = 2.4, GAL_DELAY = 1.2;
export const AUTO_FOTOS = 15; // a reprodução automática mostra só as primeiras; o resto fica nas setas e no mural

// Câmera por capítulo (fx/fy em coordenadas normalizadas da imagem).
export const CAMS = [
  { fx: .62, fy: .6, zoom: 1 }, { fx: .64, fy: .6, zoom: 1 }, { fx: .66, fy: .6, zoom: 1 },
  { fx: .64, fy: .6, zoom: 1.03 }, { fx: .63, fy: .6, zoom: 1 }, { fx: .66, fy: .62, zoom: 1.05 },
  { fx: .74, fy: .9, zoom: 1.5 }, // 06: close no primeiro encontro
  { fx: .68, fy: .62, zoom: 1.08 }, // 07: primeiro beijo
  { fx: .65, fy: .6, zoom: 1 }, // 08: oficialmente namorados
  { fx: .7, fy: .7, zoom: 1.15 }, // 09: aliança
  { fx: .64, fy: .58, zoom: 1.02 }, // 10: cordão de três dobras
  { fx: .66, fy: .6, zoom: 1 }, // 11: galeria
  { fx: .745, fy: .9, zoom: 1.3 }, // final: volta ao começo
];
// Intensidade da chuva por capítulo (narrativa emocional).
export const RAIN = [.45, .4, .4, .45, .5, .95, .75, 1, .5, .3, .25, .5, .35];
// Coreografia roteirizada (nada de eventos aleatórios).
export const SCRIPTS = {
  1: { split: true },
  3: { stumble: { who: 'him' }, watcher: 'her' },
  4: { meet: true },
  6: { endFace: 'cafe' },
  7: { stumble: { who: 'him' }, watcher: 'her' },
  8: { stumble: { who: 'her' }, watcher: 'him' },
  11: { perch: true },
  12: { home: true },
};

const words = (s) => s.trim().split(/\s+/).length;
// capítulo longo em partes: no texto (Conteudo.gs), uma linha só com --- separa a parte 1 da 2
export const PARTE = /\n\s*-{3,}\s*\n/;
export const partes = (text) => String(text || '').split(PARTE);

export class Director {
  constructor(chapters, { reduced = false, photoCount = 30, onChange = () => {} } = {}) {
    this.chapters = chapters; this.reduced = reduced; this.photoCount = photoCount; this.onChange = onChange;
    this.refreshText();
    this.started = false; this.playing = false; this.ended = false; this.stage = true;
    this.ch = 0; this.epoch = 0; this.t = 0; this.layout = null;
    this.pokeSerial = 0; this.photoSerial = 0; this.rainVisible = true;
    this.tumbleSerial = 0; this.seatSerial = 0; this.trip = null; this.onFall = () => {};
    this._reset();
  }
  refreshText() {
    // tempo de leitura de cada parte (cada uma com o seu mínimo/máximo); o capítulo soma as partes
    this.reads = this.chapters.map((c) => partes(c.text).map((p, i) => clamp((i ? 0 : words(c.title) * 0.3) + words(p) * 0.34 + 1.2, 5, 18)));
    this.read = this.reads.map((r) => r.reduce((a, b) => a + b, 0));
  }
  parte() { // em que parte do capítulo o tempo está
    const r = this.reads[this.ch]; if (!r || r.length < 2) return 0;
    let acc = LEAD;
    for (let i = 0; i < r.length - 1; i++) { acc += r[i]; if (this.t < acc) return i; }
    return r.length - 1;
  }
  seekParte(k) { const r = this.reads[this.ch] || [0]; this.t = LEAD + r.slice(0, clamp(k, 0, r.length - 1)).reduce((a, b) => a + b, 0) + 0.01; this._parte(); }
  _parte() { const p = this.parte(); if (p !== this.lastParte) { this.lastParte = p; this.onChange(); } }
  next() { const n = (this.reads[this.ch] || [0]).length, p = this.parte(); if (p < n - 1) this.seekParte(p + 1); else this.go(this.ch + 1); }
  prev() { const p = this.parte(); if (p > 0) this.seekParte(p - 1); else this.go(this.ch - 1); }
  _reset() {
    this.t = 0; this.syncs = {}; this.flags = {}; this.need = { him: 0, her: 0 };
    this.runnerEnded = { him: false, her: false }; this.lastPhoto = -1; this.lastParte = 0; this.epoch++; this._planTrip();
  }
  snapshot() { return { started: this.started, playing: this.playing, ch: this.ch, photo: this.photoIndex(), ended: this.ended, parte: this.parte() }; }
  start() { this.started = true; this.go(0); this.playing = true; this.onChange(); }
  go(i) {
    i = clamp(i, 0, this.chapters.length - 1);
    if (i !== this.ch) this.layout = null;
    this.ch = i; this.ended = false; this._reset(); this.onChange();
  }
  setPlaying(v) {
    if (!this.started) return;
    if (v && this.ended) { this.go(0); }
    this.playing = v; this.onChange();
  }
  dur() {
    const c = this.chapters[this.ch];
    if (c.gallery) return LEAD + GAL_DELAY + Math.min(this.photoCount, AUTO_FOTOS) * PHOTO_T + TAIL;
    return LEAD + Math.max(this.read[this.ch], this.need.him, this.need.her) + (c.ending ? END_TAIL : TAIL);
  }
  photoIndex() {
    if (!this.chapters[this.ch].gallery) return 0;
    return clamp(Math.floor((this.t - LEAD - GAL_DELAY) / PHOTO_T), 0, this.photoCount - 1);
  }
  seekPhoto(k) {
    if (k >= AUTO_FOTOS && this.playing) { this.playing = false; this.onChange(); } // passou das automáticas: pausa para não pular de capítulo
    this.t = LEAD + GAL_DELAY + clamp(k, 0, this.photoCount - 1) * PHOTO_T + 0.01; this._photo();
  }
  _photo() {
    if (!this.chapters[this.ch].gallery) return;
    const i = this.photoIndex();
    if (i !== this.lastPhoto) { this.lastPhoto = i; this.photoSerial++; this.onChange(); }
  }
  tick(dt) {
    if (!this.started || !this.playing) return;
    this.t += dt; this._photo(); this._parte();
    if (this.t >= this.dur()) {
      const done = !this.stage || (this.runnerEnded.him && this.runnerEnded.her) || this.t > this.dur() + 6;
      if (!done) return;
      if (this.ch < this.chapters.length - 1) this.go(this.ch + 1);
      else { this.playing = false; this.ended = true; this.onChange(); }
    }
  }
  poke() { this.pokeSerial++; }          // pulinho dos corredores (toque duplo / balanço leve)
  tumble() { this.tumbleSerial++; }      // todo mundo cai (balanço forte)
  seatFall() { this.seatSerial++; }      // só o casal sentado cai (toque nele)
  // Tropeço ALEATÓRIO: em ~metade dos capítulos, um dos dois (sorteado) escorrega num momento sorteado.
  _planTrip() {
    const c = this.chapters[this.ch], sc = SCRIPTS[this.ch] || {};
    const ok = AUTO_FALLS && !this.reduced && !c.gallery && !c.ending && !sc.stumble && !sc.home && !sc.meet;
    this.trip = ok && Math.random() < 0.5
      ? { at: LEAD + 1.2 + Math.random() * Math.max(2, this.read[this.ch] * 0.6), who: Math.random() < 0.5 ? 'him' : 'her', done: false }
      : null;
  }
  setNeed(role, secs) { this.need[role] = secs; }
  arrive(id, role) { (this.syncs[id] ||= {})[role] = true; }
  synced(id) { const s = this.syncs[id]; return !!(s && s.him && s.her); }
}
