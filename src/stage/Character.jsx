import React, { forwardRef, useEffect, useImperativeHandle, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

export const MODEL_BASE = `${import.meta.env.BASE_URL}modelos/`;
['ele.glb', 'ela.glb'].forEach((f) => useGLTF.preload(MODEL_BASE + f));

// Se o modelo olhar para o lado errado, ajuste AQUI (radianos). 0 = frente do modelo em +Z (padrão Mixamo).
export const MODEL_YAW = 0;

const ALIASES = { idle: ['idle', 'breathing'], run: ['run', 'walk'], jump: ['jump'], fall: ['fall'], sit: ['sit'], kiss: ['kiss'], walk: ['walk'] };

function findClip(clips, role) {
  const names = clips.map((c) => c.name.toLowerCase());
  for (const a of ALIASES[role] || [role]) {
    let i = names.findIndex((n) => n === a);
    if (i < 0) i = names.findIndex((n) => n.endsWith(a));
    if (i < 0) i = names.findIndex((n) => n.includes(a));
    if (i >= 0) return clips[i];
  }
  return null;
}

// Trava o deslocamento horizontal do quadril: a trajetória é nossa, não do clipe.
// `up` = eixo LOCAL do quadril que aponta para cima no mundo (o esqueleto destes modelos é girado,
// então o "para frente" da corrida não é o z local). Os outros dois eixos ficam parados.
function lockRoot(clip, up = 1) {
  const c = clip.clone();
  c.tracks.forEach((tr) => {
    if (/hips\.position$/i.test(tr.name)) {
      const v = tr.values;
      for (let j = 0; j < 3; j++) if (j !== up) for (let i = j; i < v.length; i += 3) v[i] = v[j];
    }
  });
  return c;
}
function hipsUpAxis(root) {
  let hips = null; root.traverse((o) => { if (!hips && o.isBone && /hips$/i.test(o.name)) hips = o; });
  if (!hips?.parent) return 1;
  const q = hips.parent.getWorldQuaternion(new THREE.Quaternion());
  let up = 1, best = -1;
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((a, i) => { const y = Math.abs(new THREE.Vector3(...a).applyQuaternion(q).y); if (y > best) { best = y; up = i; } });
  return up;
}

export const Character = forwardRef(function Character({ file, fade = false }, ref) {
  const gltf = useGLTF(MODEL_BASE + file);

  const rig = useMemo(() => {
    const copy = cloneSkeleton(gltf.scene); // clona esqueleto corretamente
    const mats = [];
    copy.traverse((o) => {
      if (o.isMesh) {
        o.frustumCulled = false;
        if (fade) { // só o "passado" (casal sentado) precisa de materiais próprios para esmaecer
          o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.push(m));
        }
      }
    });
    copy.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(copy);
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    copy.position.set(-center.x, -box.min.y, -center.z);
    const holder = new THREE.Group(); holder.add(copy); holder.scale.setScalar(1 / Math.max(size.y, 1e-3));
    const yaw = new THREE.Group(); yaw.add(holder);
    const outer = new THREE.Group(); outer.add(yaw);
    const mixer = new THREE.AnimationMixer(copy);
    const up = hipsUpAxis(copy);
    const st = { cur: null, then: null, actions: {} };
    console.info('[animações]', file, gltf.animations.map((a) => a.name));

    const getAction = (role) => {
      if (st.actions[role] === undefined) {
        const clip = findClip(gltf.animations, role);
        // sentar/beijar mantêm a trava antiga (o encaixe na cadeira foi ajustado com ela)
        st.actions[role] = clip ? mixer.clipAction(role === 'sit' || role === 'kiss' ? lockRoot(clip, 1) : lockRoot(clip, up)) : null;
      }
      return st.actions[role];
    };
    const api = {
      outer, yaw, mixer,
      dur: (role) => getAction(role)?.getClip().duration ?? 1,
      has: (role) => !!getAction(role),
      play(role, o = {}) {
        const a = getAction(role) || getAction('idle');
        if (!a) return;
        const once = !!o.once, ts = o.ts ?? 1;
        if (st.cur === a && !o.restart) { a.timeScale = ts; return; }
        const prev = st.cur, f = o.fade ?? 0.18;
        a.reset(); a.enabled = true; a.setEffectiveWeight(1);
        a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
        a.clampWhenFinished = once; a.timeScale = ts;
        if (o.from === 'end') a.time = a.getClip().duration;
        st.then = o.then || null;
        if (prev && prev !== a && f > 0) { a.fadeIn(f); a.play(); prev.fadeOut(f); }
        else { if (prev && prev !== a) prev.stop(); a.play(); }
        st.cur = a;
      },
      setTimeScale: (ts) => { if (st.cur) st.cur.timeScale = ts; },
      update: (dt) => mixer.update(dt),
      setOpacity(o) { mats.forEach((m) => { m.transparent = o < 0.999; m.opacity = o; m.depthWrite = o > 0.5; }); outer.visible = o > 0.01; },
      // Mede o corpo SENTADO (com skinning real) para encaixar na cadeira por geometria, não por "chute".
      measureSeated(yawRad) {
        const a = getAction('sit');
        if (!a) { console.warn('[sit] clipe não encontrado em', file); return { height: 0.76, hipX: 0, minY: 0, hipY: null }; }
        yaw.rotation.y = yawRad;
        a.reset().play(); a.time = a.getClip().duration * 0.9; mixer.update(0);
        outer.updateMatrixWorld(true);
        const b = new THREE.Box3();
        try { b.setFromObject(outer, true); } catch { b.setFromObject(outer); }
        let hipX = 0, hipY = null;
        copy.traverse((o) => { if (o.isBone && /hips/i.test(o.name) && hipY === null) { const v = o.getWorldPosition(new THREE.Vector3()); hipX = v.x || 0; hipY = v.y; } });
        a.stop();
        let height = b.max.y - b.min.y;
        if (!(height > 0.3) || height > 0.9) height = 0.76; // pose não aplicada: usa proporção humana
        return { height, hipX, minY: b.min.y, hipY: Number.isFinite(hipY) ? hipY : null };
      },
    };
    mixer.addEventListener('finished', (e) => {
      if (e.action === st.cur && st.then) { const t = st.then; st.then = null; api.play(t, { fade: 0.25 }); }
    });
    return { outer, copy, mixer, mats, api };
  }, [gltf, fade, file]);

  useImperativeHandle(ref, () => rig.api, [rig]);
  useEffect(() => () => {
    rig.mixer.stopAllAction(); rig.mixer.uncacheRoot(rig.copy); rig.mats.forEach((m) => m.dispose());
  }, [rig]);
  return <primitive object={rig.outer} />;
});
