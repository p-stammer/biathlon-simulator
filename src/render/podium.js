import * as THREE from '../../vendor/three.module.min.js';
import { rnd } from './geo.js';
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
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const colors = ['#ffd267', '#d2e2f7', '#efa36b'];
  const pieces = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.032, 0.068),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 96);
  const piece = new THREE.Object3D();
  for (let i = 0; i < pieces.count; i++) pieces.setColorAt(i, new THREE.Color(['#ffcc39','#fff4da','#33eacb','#ff586c'][i%4]));
  pieces.frustumCulled = false;
  if (!still) scene.add(pieces);
  const podium = result.rows.slice(0, 3).map((row, i) => {
    const athlete = career.athletes.find((a) => a.id === (row.id ?? row.representative));
    if (!athlete) return null;
    const model = new SkierModel(scene);
    const sk = { athlete, bib: i + 1, state: 'done', phase: 0, ratio: 0, vd: 0 };
    model.dress(sk, colors[i]);
    model.group.position.set([0, -1.27, 1.27][i], [0.48, 0.22, 0.08][i], 0);
    const platform = new THREE.Mesh(stage, surface);
    platform.scale.y = model.group.position.y;
    platform.position.set(model.group.position.x, platform.scale.y / 2, 0);
    scene.add(platform);
    model.group.rotation.y = Math.PI + [0, -0.18, 0.18][i];
    model.rifle.visible = false;
    const medal = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.071, 0.018, 24), new THREE.MeshStandardMaterial({ color: colors[i], metalness: 0.35 }));
    medal.rotation.x = Math.PI / 2;
    medal.position.set(0, 0.21, -0.17);
    model.torso.add(medal);
    return { sk, model, medal };
  });
  let frame, start, last;
  function draw(now) {
    start ??= now;
    const elapsed = (now - start) / 1000;
    const dt = still || last == null ? 0 : Math.min(0.09, (now - last) / 1000);
    last = now;
    for (let i = 0; !still && i < pieces.count; i++) {
      const t = elapsed - rnd(i+91) * 2.1;
      piece.position.set((rnd(i+132)-0.5)*4 + 0.18*Math.sin(t*4+i), 3.1 - t*(0.75+rnd(i)*0.7), i%3 ? -0.8 : 0.7);
      piece.rotation.set(t*5+i, t*3, t*2+i);
      piece.updateMatrix();
      pieces.setMatrixAt(i, piece.matrix);
    }
    pieces.instanceMatrix.needsUpdate = true;
    for (const [i, entry] of podium.entries()) {
      if (!entry) continue;
      const { sk, model } = entry;
      const pose = i === 0 ? 'cheer' : i === 1 ? 'wave' : 'salute';
      model.pose(sk, dt, still || elapsed > 0.2 + i * 0.32 ? pose : 'stand');
      for (const s of model.sides) s.pole.visible = false;
      if (!still && i === 0) model.group.position.y = 0.48 + 0.15 * Math.max(0, Math.sin((elapsed - 0.45) * 6)) * (elapsed < 1 ? 1 : 0);
    }
    renderer.render(scene, camera);
    if (!still && elapsed < 6.4) frame = requestAnimationFrame(draw);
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
    for (const entry of podium) if (entry) { entry.medal.geometry.dispose(); entry.medal.material.dispose(); }
    pieces.geometry.dispose(); pieces.material.dispose(); pieces.dispose();
    stage.dispose(); surface.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
