// Alle Geräusche entstehen lokal. Der erste Start erfolgt im Klick auf „Rennen starten“.
export const soundEnabled = () => localStorage.getItem('biathlon-ton') !== '0';
export const setSound = (on) => localStorage.setItem('biathlon-ton', on ? '1' : '0');

export class RaceAudio {
  constructor() {
    this.enabled = soundEnabled();
    if (this.enabled) this.unlock();
  }

  unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!this.ctx) {
      try { this.ctx = new Audio(); } catch { return; }
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(c.destination);
      this.buffer = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
      const data = this.buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.glide = this.noise(2150);
      this.air = this.noise(880);
      this.crowd = this.noise(490);
      this.wind = this.noise(295);
      this.breath = this.stride = 0;
      this.nextClap = 0;
    }
    this.ctx.resume().catch(() => {});
  }

  noise(hz, duration = 0, level = 0) {
    const c = this.ctx, src = c.createBufferSource(), gain = c.createGain(), tone = c.createBiquadFilter();
    src.buffer = this.buffer;
    src.loop = !duration;
    tone.type = 'bandpass';
    tone.frequency.value = hz;
    gain.gain.value = level;
    src.connect(tone).connect(gain).connect(this.master);
    src.start(0, Math.random());
    if (duration) {
      gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
      src.stop(c.currentTime + duration);
    }
    return gain.gain;
  }

  event(type, hit) {
    if (!this.ctx || !this.enabled) return;
    if (type === 'shot' || type === 'start') {
      this.noise(3300, 0.14, 0.65);
      this.noise(330, 0.65, 0.82);
      if (hit) this.noise(6400, 0.3, 0.18);
    }
    if (type === 'finish' || type === 'range-out' && hit) this.noise(720, 1.65, 0.45);
  }

  update(sk, race, dt, held) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    this.breath += dt * (1.9 + (sk.pulse - 100) * 0.032);
    const exertion = Math.max(0, (sk.pulse - 112) / 88);
    this.stride += dt * (5.5 + 2.8 * sk.ratio);
    const step = sk.tuck ? 0 : (1 + Math.cos(this.stride)) / 2;
    this.glide.setTargetAtTime(Math.min(1, sk.v / 11) * (0.042 + step * 0.044 + (sk.braking ? 0.14 : 0)), t, 0.06);
    this.air.setTargetAtTime(held ? 0 : exertion * 0.13 * Math.max(0, Math.sin(this.breath)), t, 0.08);
    const gust = 0.65 + 0.35 * Math.sin(race.time * 0.41);
    this.wind.setTargetAtTime(held ? 0 : gust * Math.abs(race.wind) * 0.125, t, 0.25);
    const distance = Math.abs(sk.dist - Math.round(sk.dist / race.track.length) * race.track.length);
    const cheering = sk.state === 'done' ? 1 : sk.state === 'range' ? 0.06 : Math.max(0, 1 - distance / 95);
    const finale = sk.lap >= race.def.laps - 1 && sk.track === race.track && race.total - sk.dist < 100;
    this.crowd.setTargetAtTime(0.009 + cheering * (finale ? 1.65 : 1) * (0.16 + 0.03 * Math.sin(t * 3)), t, 0.25);
    if (cheering > 0.18 && t > this.nextClap) {
      this.noise(1200 + Math.random() * 1600, 0.09, cheering * 0.19);
      this.nextClap = t + 0.04 + Math.random() * 0.12;
    }
  }

  pause(on) {
    if (!on && this.enabled) this.unlock();
    this.master?.gain.setTargetAtTime(on || !this.enabled ? 0 : 0.6, this.ctx.currentTime, 0.02);
  }

  toggle() {
    this.enabled = !this.enabled;
    setSound(this.enabled);
    if (this.enabled) this.unlock();
    this.pause(true);
  }

  dispose() { this.ctx?.close().catch(() => {}); }
}
