import * as THREE from '../../vendor/three.module.min.js';
import { SkierModel } from './skier.js';

// Eigene Bühne für die ersten drei Plätze. Die Namen bleiben als HTML auch ohne WebGL lesbar.
export function ceremony(box, career, result) {
  const canvas = box.querySelector('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) { canvas.hidden = true; return () => {}; }
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1.9, 1.9, 2.85, 0, 0.1, 15);
  camera.position.z = 5;
  const key = new THREE.DirectionalLight('#fff1cd', 2);
  key.position.set(-2, 4, 4);
  scene.add(key, new THREE.HemisphereLight('#f0fbff', '#abc6e8', 1.95));
  const stage = new THREE.BoxGeometry(1.24, 1, 0.84);
  const surface = new THREE.MeshLambertMaterial({ color: '#adc9e8' });
  const podium = result.rows.slice(0, 3).map((row, i) => {
    const athlete = career.athletes.find((a) => a.id === (row.id ?? row.representative));
    if (!athlete) return null;
    const model = new SkierModel(scene);
    const sk = { athlete, bib: i + 1, state: 'done', phase: 0, ratio: 0, vd: 0 };
    model.dress(sk, ['#ffd267', '#d2e2f7', '#efa36b'][i]);
    model.group.position.set([0, -1.27, 1.27][i], [0.48, 0.22, 0.08][i], 0);
    const platform = new THREE.Mesh(stage, surface);
    platform.scale.y = model.group.position.y;
    platform.position.set(model.group.position.x, platform.scale.y / 2, 0);
    scene.add(platform);
    model.group.rotation.y = Math.PI + [0, -0.18, 0.18][i];
    model.rifle.visible = false;
    return { sk, model };
  });
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame, start;
  function draw(now) {
    start ??= now;
    const elapsed = (now - start) / 1000;
    for (const [i, entry] of podium.entries()) {
      if (!entry) continue;
      const { sk, model } = entry;
      model.pose(sk, still ? 0 : 0.04, still || elapsed > 0.15 + i * 0.28 ? 'cheer' : 'stand');
      for (const s of model.sides) s.pole.visible = false;
      if (!still) model.group.rotation.z = Math.sin(elapsed * 4 + i) * 0.035;
    }
    renderer.render(scene, camera);
    if (!still && elapsed < 4) frame = requestAnimationFrame(draw);
  }
  const resize = new ResizeObserver(() => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    renderer.render(scene, camera);
  });
  resize.observe(canvas);
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    stage.dispose(); surface.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
