import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Character, MODEL_YAW } from './Character';
import { CAFE, clamp, computeFrame, damp, imgToScreen, lerp, smooth } from '../lib/frame';
import { CAMS, RAIN, SCRIPTS } from '../lib/director';
import { buildRoute } from '../lib/route';

const RUN_YAW = 1.25;  // ~72°: corre de lado, mas ainda mostra um pouco do rosto
const FACE_YAW = 1.05;

function CameraRig({ D, shared, dom }) {
  const c = useRef({ ...CAMS[0] });
  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), { width: w, height: h } = state.size;
    const t = CAMS[D.ch] || CAMS[0];
    const drift = D.reduced ? 0 : Math.sin(state.clock.elapsedTime * 0.07) * 0.012;
    c.current.fx = damp(c.current.fx, t.fx + drift, 1.8, dt);
    c.current.fy = damp(c.current.fy, t.fy, 1.8, dt);
    c.current.zoom = damp(c.current.zoom, t.zoom, 1.8, dt);
    const F = computeFrame(w, h, c.current);
    shared.current.frame = F;
    const d = dom.current, tf = `translate3d(${F.tx}px,${F.ty}px,0) scale(${F.s})`;
    if (d.bg) d.bg.style.transform = tf;
    if (d.front) { d.front.style.transform = tf; d.front.style.opacity = D.ch === CAMS.length - 1 ? 0 : 1; }
    if (d.seatHit) {
      const vis = D.started && !D.flags.pastFade && !D.chapters[D.ch].gallery;
      d.seatHit.style.display = vis ? 'block' : 'none';
      if (vis) {
        const a = imgToScreen(F, CAFE.seats[0].x - 95, CAFE.floorY - CAFE.seatedH - 30), b = imgToScreen(F, CAFE.seats[1].x + 95, CAFE.floorY);
        Object.assign(d.seatHit.style, { left: a.x + 'px', top: a.y + 'px', width: (b.x - a.x) + 'px', height: (b.y - a.y) + 'px' });
      }
    }
    if (d.markers) {
      const pts = [...CAFE.seats.map((s) => [s.x, s.y]), ...CAFE.seats.map((s) => [s.x, CAFE.floorY]), ...CAFE.home.map((s) => [s.x, s.y])];
      d.markers.forEach((m, i) => { if (m && pts[i]) { const p = imgToScreen(F, pts[i][0], pts[i][1]); m.style.transform = `translate(${p.x}px,${p.y}px)`; } });
    }
  });
  return null;
}

function CafePerson({ idx, file, D, shared, lite }) {
  const ref = useRef(), fit = useRef(null), acc = useRef(0), op = useRef(1);
  const poke = useRef(D.seatSerial + D.tumbleSerial), fall = useRef(0), ft = useRef(0); // fall: 0 sentado, 1 caindo, 2 levantando
  useEffect(() => {
    const api = ref.current; if (!api) return;
    fit.current = api.measureSeated(CAFE.yaw[idx] + MODEL_YAW * 0);
    const once = api.dur('sit') < 3;
    api.play('sit', { once, ts: idx ? 0.93 : 1, fade: 0 });
    if (idx) api.update(1.3);
  }, [idx]);
  useFrame((state, dtRaw) => {
    const api = ref.current, F = shared.current.frame, f = fit.current;
    if (!api || !F || !f) return;
    const dt = Math.min(dtRaw, 0.05), w = state.size.width, h = state.size.height;
    const k = (CAFE.seatedH * CAFE.seatedScale * F.s) / f.height;
    const p = imgToScreen(F, CAFE.seats[idx].x, CAFE.floorY);
    // quadril apoiado no assento (os pés podem ficar um pouco acima do chão, como gente pequena na cadeira)
    const yFeet = h / 2 - p.y - f.minY * k;
    const yHip = f.hipY == null ? yFeet : h / 2 - imgToScreen(F, 0, CAFE.seats[idx].y - CAFE.hipAboveSeat).y - f.hipY * k;
    api.outer.scale.setScalar(k);
    api.outer.position.set(p.x - w / 2 - f.hipX * k, Math.max(yFeet, yHip), 0);
    const trig = D.seatSerial + D.tumbleSerial;
    if (trig !== poke.current) { // toque no casal ou balanço forte: quem está sentado cai e levanta
      poke.current = trig;
      if (!fall.current && op.current > 0.5 && api.has('fall')) {
        fall.current = 1; ft.current = 0;
        api.play('fall', { once: true, restart: true, fade: 0.12, ts: 1 });
      }
    }
    if (fall.current) {
      ft.current += dt;
      const fd = api.dur('fall');
      if (fall.current === 1 && ft.current > fd + 0.5) { // fica um instante no chão
        fall.current = 2; ft.current = 0;
        api.play('fall', { once: true, restart: true, from: 'end', ts: -1.3, fade: 0 }); // toca ao contrário = levanta
      } else if (fall.current === 2 && ft.current > fd / 1.3 + 0.1) {
        fall.current = 0;
        api.play('sit', { once: api.dur('sit') < 3, ts: idx ? 0.93 : 1, restart: true, fade: 0.25 });
      }
      api.update(dt); acc.current = 0; // durante a queda anima em taxa cheia
    } else {
      acc.current += dt;
      const step = lite ? 1 / 10 : 1 / 24; // o "passado" anima em taxa reduzida
      if (acc.current >= step) { api.update(acc.current); acc.current = 0; }
    }
    const target = D.flags.pastFade ? 0 : 1;
    if (Math.abs(op.current - target) > 0.002) { op.current = damp(op.current, target, 1.6, dt); api.setOpacity(op.current); }
  });
  return <Character ref={ref} file={file} fade />;
}

const lit = (el) => { if (!el || !el.classList) return; el.classList.remove('lit'); requestAnimationFrame(() => el.classList.add('lit')); };
const shortest = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

function Runner({ role, file, D, shared }) {
  const ref = useRef();
  const S = useMemo(() => ({ epoch: -1, sig: '', segs: [], c: 0, i: 0, yaw: 0, sq: 0, hop: 0, hopId: 0, syncGo: false, waitT: 0,
    poke: 0, photo: 0, key: '', type: '', x: 0, y: 0, ts: 1,
    tum: D.tumbleSerial, pend: false, fall: 0, ft: 0, px: 0, py: 0, snap: true }), []);
  useEffect(() => { shared.current.runners[role] = S; }, [role, S, shared]);

  useFrame((state, dtRaw) => {
    const api = ref.current; if (!api) return;
    const dt = Math.min(dtRaw, 0.1), w = state.size.width, h = state.size.height, root = api.outer; // mesmo limite do relógio da história: celular lento não fica para trás
    const L = D.layout;
    if (!D.started || !L || L.ch !== D.ch) { root.visible = false; return; }
    const script = SCRIPTS[D.ch] || {};

    const sig = `${L.v}|${w}|${h}`;
    if (S.epoch !== D.epoch || S.sig !== sig) {
      const fresh = S.epoch !== D.epoch;
      S.epoch = D.epoch; S.sig = sig;
      const H = clamp(L.fontPx * 2.3, 32, w < 520 ? 46 : 64);
      const F = computeFrame(w, h, CAMS[D.ch]);
      const hp = (i) => imgToScreen(F, CAFE.home[i].x, CAFE.home[i].y);
      const po = L.polaroid;
      const route = buildRoute({
        lines: L.lines, role, H, vw: w, script, reduced: false, /* sempre correm: a corrida é a história (o modo reduzido só corta extras) */
        target: D.read[D.ch] * 3, /* tempo máx. da rota: maior = mais pulinhos curtos */ delay: role === 'her' ? 0.9 : 0,
        home: script.home ? { him: hp(0), her: hp(1), h: CAFE.seatedH * 1.05 * F.s } : null,
        perch: po ? { him: { x: po.x0 + 16, y: po.top }, her: { x: po.x1 - 16, y: po.top } } : null,
      });
      S.segs = route.segs; D.setNeed(role, route.total + (script.home ? 1 : 0));
      if (fresh) { S.c = D.playing ? 0 : route.settle; S.i = 0; S.syncGo = false; S.key = ''; S.poke = D.pokeSerial; S.photo = D.photoSerial; S.snap = true; S.fall = 0; S.pend = false; S.tum = D.tumbleSerial; }
      S.i = 0; while (S.i < S.segs.length - 1 && S.c >= S.segs[S.i].t1) S.i++;
    }

    let seg = S.segs[S.i];
    const locked = seg.type === 'jump' || seg.type === 'fall' || seg.type === 'recover' || (seg.type === 'sync' && S.syncGo);
    const P = shared.current.runners[role === 'him' ? 'her' : 'him'];
    if (D.tumbleSerial !== S.tum) { S.tum = D.tumbleSerial; S.pend = seg.type !== 'hidden'; } // balanço forte: todo mundo cai
    const T = D.trip; // tropeço aleatório do capítulo (sorteado em director.js)
    if (T && !T.done && T.who === role && D.playing && D.t >= T.at && seg.type === 'run' && !locked && !S.fall) { T.done = true; S.pend = true; D.onFall(); }
    if (S.pend && !locked && !S.fall) { S.pend = false; S.fall = 1; S.ft = 0; S.hopId++; }
    if (D.pokeSerial !== S.poke) { S.poke = D.pokeSerial; S.hop = 0.7; S.hopId++; }
    if (D.photoSerial !== S.photo) { S.photo = D.photoSerial; if (seg.type === 'end' && seg.perch) { S.hop = 0.6; S.hopId++; } }

    let adv = D.playing || locked;
    const watching = (script.watcher === role || !script.watcher) && P && (P.type === 'fall' || P.type === 'recover') && !locked && !S.fall;
    if (watching) adv = false;
    const hopping = S.hop > 0 && !locked && !S.fall;
    if (hopping) { adv = false; S.hop -= dt; }
    if (S.fall) adv = false;
    if (adv) S.c += dt;
    while (S.i < S.segs.length - 1 && S.c >= S.segs[S.i].t1) {
      const done = S.segs[S.i];
      if (done.type === 'jump') { S.sq = 0.09; lit(done.el); }
      S.i++; S.syncGo = false; S.waitT = 0;
    }
    seg = S.segs[S.i];
    if (seg.type === 'sync' && !S.syncGo) {
      D.arrive(seg.id, role); S.waitT += dt;
      if (D.synced(seg.id) || S.waitT > 12) { S.syncGo = true; D.arrive(seg.id, role === 'him' ? 'her' : 'him'); if (seg.id === 'home') D.flags.pastFade = true; }
      else S.c = Math.min(S.c, seg.t0 + 1e-3);
    }
    if (seg.type === 'end') D.runnerEnded[role] = true;

    const u = Number.isFinite(seg.dur) && seg.dur > 0 ? clamp((S.c - seg.t0) / seg.dur) : 0;
    let x = seg.x0, y = seg.y0, hh = lerp(seg.h0 ?? 40, seg.h1 ?? 40, smooth(u));
    let anim = 'idle', yawT = 0, ts = 1, lift = 0, o = {};
    const toward = (px) => (Math.abs(px - S.x) < 8 ? 0 : Math.sign(px - S.x) * FACE_YAW);
    switch (seg.type) {
      case 'run': x = lerp(seg.x0, seg.x1, u); y = lerp(seg.y0, seg.y1, u); anim = 'run'; yawT = seg.dir * RUN_YAW;
        ts = clamp((Math.abs(seg.x1 - seg.x0) / seg.dur) / (hh * 2.4), 0.55, 1.4); break;
      case 'jump': x = lerp(seg.x0, seg.x1, u); y = lerp(seg.y0, seg.y1, u); lift = seg.arc * 4 * u * (1 - u);
        anim = 'jump'; yawT = seg.dir * RUN_YAW; ts = clamp(api.dur('jump') / seg.dur, 0.8, 1.7); o = { once: true, fade: 0.14 }; break;
      case 'fall': anim = 'fall'; yawT = seg.dir * RUN_YAW * 0.8; o = { once: true, fade: 0.1 }; break;
      case 'recover': anim = 'fall'; ts = -1.2; o = { once: true, from: 'end', then: 'idle', fade: 0.05 }; yawT = seg.dir * RUN_YAW * 0.8; break;
      case 'sync':
        yawT = P ? toward(P.x) : 0;
        if (S.syncGo) { anim = 'jump'; ts = 1.8; lift = Math.sin(Math.PI * Math.min(1, u * 1.6)) * hh * 0.35; o = { once: true }; }
        break;
      case 'end':
        anim = seg.anim || 'idle'; if (anim === 'kiss') o = { once: true, then: 'idle' };
        yawT = seg.face === 'cafe' ? FACE_YAW : seg.face === 'partner' && P ? toward(P.x) : 0; break;
      default: break;
    }
    if (!D.playing && !locked && anim !== 'kiss') { anim = 'idle'; yawT = 0; ts = 1; o = {}; } // pausa: olha para quem lê
    if (watching && P) { anim = 'idle'; yawT = toward(P.x); ts = 1; o = {}; }
    if (hopping) { anim = 'jump'; ts = 2; o = { once: true, fade: 0.08 }; lift = Math.sin(Math.PI * clamp(1 - S.hop / 0.7)) * hh * 0.5; yawT = 0; }
    if (S.fall) { // queda: cai, fica um instante no chão e levanta (o clipe "fall" tocado ao contrário)
      const fd = api.dur('fall'); S.ft += dt;
      if (S.fall === 1 && S.ft > fd + 0.4) { S.fall = 2; S.ft = 0; S.hopId++; }
      else if (S.fall === 2 && S.ft > fd / 1.3 + 0.1) { S.fall = 0; S.hopId++; }
      if (S.fall) {
        anim = 'fall'; lift = 0; yawT = (seg.dir || 0) * RUN_YAW * 0.8;
        if (S.fall === 1) { ts = 1; o = { once: true, fade: 0.1 }; }
        else { ts = -1.3; o = { once: true, from: 'end', restart: true, fade: 0.05 }; }
      }
    }

    const key = anim + (o.once ? `:${S.i}:${S.hopId}` : '');
    if (key !== S.key) { S.key = key; S.ts = ts; api.play(anim, { ...o, ts }); }
    else if (anim === 'run') { S.ts = damp(S.ts, ts, 6, dt); api.setTimeScale(S.ts); }
    api.update(dt);

    S.yaw += shortest(S.yaw, yawT) * (1 - Math.exp(-9 * dt));
    api.yaw.rotation.y = S.yaw + MODEL_YAW;
    S.sq = Math.max(0, S.sq - dt);
    const q = S.sq / 0.09;
    root.visible = seg.type !== 'hidden';
    if (S.snap || seg.type === 'hidden') { S.px = x; S.py = y; S.snap = false; }
    else { const g = 1 - Math.exp(-20 * dt); S.px += (x - S.px) * g; S.py += (y - S.py) * g; }
    root.position.set(S.px - w / 2, h / 2 - S.py + lift, role === 'him' ? 100 : 120);
    root.scale.set(hh * (1 + 0.05 * q), hh * (1 - 0.06 * q), hh * (1 + 0.05 * q));
    S.type = S.fall ? 'fall' : seg.type; S.x = x; S.y = y;
  });
  return <Character ref={ref} file={file} />;
}

function Rain({ D, lite }) {
  const geo = useRef(), mat = useRef(), lv = useRef(0.4);
  const N = lite ? 150 : 260;
  const data = useMemo(() => ({ pos: new Float32Array(N * 6),
    d: Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), v: 0.6 + Math.random() * 0.6, l: 10 + Math.random() * 14 })) }), [N]);
  useEffect(() => { geo.current.setAttribute('position', new THREE.BufferAttribute(data.pos, 3)); }, [data]);
  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), w = state.size.width, h = state.size.height;
    lv.current = damp(lv.current, D.rainVisible ? RAIN[D.ch] ?? 0.4 : 0, 1.2, dt);
    const n = Math.floor(N * (0.35 + 0.65 * lv.current)), sp = (D.reduced ? 0.5 : 1) * h * 0.9;
    for (let i = 0; i < n; i++) {
      const r = data.d[i];
      if (r.x <= 1) { r.x *= w; r.y *= h; } // primeira vez: normalizado -> px
      r.y += sp * r.v * (0.7 + lv.current * 0.6) * dt; r.x -= sp * r.v * 0.1 * dt;
      if (r.y > h + 30 || r.x < -30) { r.y = -30 * Math.random(); r.x = Math.random() * (w + 80); }
      const o = i * 6;
      data.pos[o] = r.x - w / 2; data.pos[o + 1] = h / 2 - r.y; data.pos[o + 2] = 200;
      data.pos[o + 3] = r.x - w / 2 - r.l * 0.1; data.pos[o + 4] = h / 2 - r.y - r.l; data.pos[o + 5] = 200;
    }
    if (geo.current.attributes.position) geo.current.attributes.position.needsUpdate = true;
    geo.current.setDrawRange(0, n * 2);
    mat.current.opacity = D.rainVisible ? 0.16 + 0.22 * lv.current : 0;
  });
  return (
    <lineSegments frustumCulled={false}>
      <bufferGeometry ref={geo} />
      <lineBasicMaterial ref={mat} color="#bcd8ff" transparent opacity={0.3} depthWrite={false} />
    </lineSegments>
  );
}

function Ready({ onReady }) { useEffect(() => { onReady && onReady(); }, [onReady]); return null; }

export default function Stage({ director: D, dom, lite, onReady }) {
  const shared = useRef({ frame: null, runners: {} });
  return (
    <>
      <CameraRig D={D} shared={shared} dom={dom} />
      <ambientLight intensity={2.1} />
      <directionalLight position={[200, 700, 500]} intensity={2.5} color="#ffd3a2" />
      <directionalLight position={[-300, 200, 400]} intensity={1.2} color="#ffb65f" />
      <CafePerson idx={0} file="ele.glb" D={D} shared={shared} lite={lite} />
      <CafePerson idx={1} file="ela.glb" D={D} shared={shared} lite={lite} />
      <Runner role="him" file="ele.glb" D={D} shared={shared} />
      <Runner role="her" file="ela.glb" D={D} shared={shared} />
      <Rain D={D} lite={lite} />
      <Ready onReady={onReady} />
    </>
  );
}
