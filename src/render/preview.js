import * as THREE from '../../vendor/three.module.min.js';
import { SkierModel, forgetFigure } from './skier.js';

/** Drehbare Avatar-Vorschau für die Charaktererstellung. Die Leinwand überlebt das Neuzeichnen der Seite. */
export class AvatarPreview {
  constructor() {
    const c = this.canvas = document.createElement('canvas');
    c.setAttribute('aria-label', 'Vorschau deines Athleten, seitlich ziehen zum Drehen');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true });
    r.shadowMap.enabled = true;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color('#a9d3f5');
    sc.add(new THREE.HemisphereLight('#e6f2ff', '#8fa5c8', 2.1));
    const sun = new THREE.DirectionalLight('#fff0d0', 1.8);
    sun.position.set(-3, 6, 5); sun.castShadow = true;
    sc.add(sun);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 32).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#eaf2fc' }));
    floor.receiveShadow = true;
    sc.add(floor);
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
    this.model = new SkierModel(sc);
    this.angle = Math.PI - 0.5; this.idle = 0;
    this.sk = { bib: 1, state: 'ski', tuck: false, ratio: 0.3, phase: 0, vd: 0 };
    let x = null;
    c.addEventListener('pointerdown', (e) => { x = e.clientX; c.setPointerCapture?.(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (x === null) return; this.angle += (e.clientX - x) * 0.012; x = e.clientX; this.idle = -2; });
    for (const ev of ['pointerup', 'pointercancel']) c.addEventListener(ev, () => { x = null; });
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.last = performance.now();
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.#draw(this.still ? 0 : dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  mount(box, athlete) { box.append(this.canvas); this.show(athlete); }

  show(d) {
    const athlete = { id: 'vorschau', nation: d.nation, gender: d.gender, height: d.height, weight: d.weight, looks: { ...d.looks } };
    if (JSON.stringify(athlete) === JSON.stringify(this.sk.athlete)) return;
    const old = this.sk.athlete;
    this.sk.athlete = athlete;
    this.model.dress(this.sk, '#ffffff');
    if (old) forgetFigure(old);
  }

  #draw(dt) {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !this.sk.athlete) return;
    if (this.w !== w || this.h !== h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    this.idle += dt;
    if (this.idle > 0) this.angle += dt * 0.35;
    this.model.pose(this.sk, dt * 0.45);
    this.model.group.rotation.y = this.angle;
    this.camera.position.set(0, 1.55, 3.9);
    this.camera.lookAt(0, 1.12, 0);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() { cancelAnimationFrame(this.raf); this.canvas.remove(); if (this.sk.athlete) forgetFigure(this.sk.athlete); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
