// 3D น้องเติม for the planner: <model-viewer> (Apache-2.0, vendored in /vendor) around mascot/nong-term.glb,
// framed inside a round "porthole" so only the upper body shows, and kept alive with a gentle random routine
// (Idle most of the time, a Wave / Nod / Think / Talk now and then). Any element with class "m3d" is upgraded;
// the <img> fallback inside it stays if WebGL, the model or the library fails.
// Clips in the GLB: Idle Talk Wave Cheer Think Worry Nod.

const SRC = new URL('../mascot/nong-term.glb', import.meta.url).href;
const LIB = new URL('../vendor/model-viewer.min.js', import.meta.url).href;
const REDUCE = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let lib;
const loadLib = () => (lib ??= import(LIB).then(() => customElements.whenDefined('model-viewer')).then(() => true).catch(() => false));

function makeActor(mv) {
  let mood = 'idle', timer, routine;
  const play = (name, once) => { if (REDUCE) return; try { mv.animationName = name; mv.play({ repetitions: once ? 1 : Infinity }); } catch { /* not ready */ } };
  mv.addEventListener('finished', () => { if (mood !== 'think' && mood !== 'worry') play('Idle', false); });
  const MOODS = { happy: () => play('Wave', true), cheer: () => play('Cheer', true), think: () => play('Think', false), worry: () => play('Worry', false), idle: () => play('Idle', false) };
  // the "always doing something" routine: every 5-9 s pick a small gesture, unless the mood is a held one
  const tick = () => {
    if (mood === 'idle' || mood === 'happy' || mood === 'cheer') {
      const pick = ['Wave', 'Nod', 'Talk', 'Idle', 'Nod', 'Idle'][Math.floor(Math.random() * 6)];
      play(pick, pick !== 'Idle');
    }
    routine = setTimeout(tick, 5000 + Math.random() * 4000);
  };
  const actor = {
    ready: false,
    mood(m) { mood = m; clearTimeout(timer); (MOODS[m] || MOODS.idle)(); },
    talk(ms = 2500) { clearTimeout(timer); const prev = mood; mood = 'talk'; play('Talk', false); timer = setTimeout(() => { mood = prev === 'talk' ? 'idle' : prev; play('Idle', false); }, ms); },
    wave() { play('Wave', true); },
    start() { clearTimeout(routine); routine = setTimeout(tick, 2500); },
    stop() { clearTimeout(routine); clearTimeout(timer); },
  };
  return actor;
}

/**
 * Upgrade every .m3d host. data-mood sets the starting mood; data-frame="bust" (default) frames the upper body for a
 * round porthole, data-frame="full" shows the whole mascot.
 */
export function hydrate3d(root = document) {
  root.querySelectorAll('.m3d:not([data-h])').forEach(async (host) => {
    host.dataset.h = '1';
    if (!(await loadLib())) return;
    if (!host.isConnected) return;
    const bust = (host.dataset.frame || 'bust') === 'bust';
    const mv = document.createElement('model-viewer');
    const attrs = {
      src: SRC, alt: 'น้องเติม', 'interaction-prompt': 'none', 'disable-zoom': '', 'disable-pan': '', 'disable-tap': '',
      'shadow-intensity': '0', exposure: '1.2', 'animation-crossfade-duration': '400', 'environment-image': 'neutral', 'tone-mapping': 'neutral',
      'camera-orbit': bust ? '0deg 86deg 1.9m' : '0deg 82deg 2.6m', 'field-of-view': bust ? '26deg' : '30deg', 'camera-target': bust ? '0m 0.92m 0m' : '0m 0.6m 0m',
    };
    for (const [k, v] of Object.entries(attrs)) mv.setAttribute(k, v);
    mv.style.cssText = 'pointer-events:none;width:100%;height:100%;opacity:0;transition:opacity .4s;--poster-color:transparent;background:transparent;outline:none';
    host.append(mv);
    const actor = makeActor(mv);
    host._actor = actor;
    mv.addEventListener('load', async () => {
      // 1) pose the model exactly like the still (Idle, t=0) BEFORE revealing it, so the still -> live swap is seamless
      try { mv.animationName = 'Idle'; mv.play(); await new Promise((r) => requestAnimationFrame(r)); mv.pause(); mv.currentTime = 0; await new Promise((r) => requestAnimationFrame(r)); } catch { /* keep going */ }
      actor.ready = true; mv.style.opacity = '1';
      host.querySelectorAll('.m3d-fallback').forEach((s) => { s.style.opacity = '0'; });
      if (REDUCE) return;
      // 2) only once the cross-fade has finished, let the idle breathing continue and the mood gesture start
      setTimeout(() => { try { mv.play({ repetitions: Infinity }); } catch { /* ignore */ } actor.mood(host.dataset.mood || 'idle'); actor.start(); }, 500);
    });
    mv.addEventListener('error', () => { mv.remove(); host._actor = null; });
  });
}

/** The actor of the first 3D mascot on the page, or a harmless stub. */
export function actor() {
  const a = document.querySelector('.m3d')?._actor;
  return a || { mood() {}, talk() {}, wave() {}, start() {}, stop() {}, ready: false };
}
