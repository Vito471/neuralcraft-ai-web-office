// Office speakers: plays the songs in the Music folder through every speaker on the floor.
// Walk around and the nearest speaker is the loudest. Nothing is downloaded or sent anywhere.
import * as THREE from 'three';
export class Speakers {
  constructor(spots, toWorld, onChange, saved) {
    this.spots = spots.map((s) => toWorld(...s)); this.onChange = onChange; this.saved = saved; this.songs = []; this.i = 0; this.ctx = null;
    this.want = saved.get('music', 'on') === 'on'; this.vol = Math.min(1, Math.max(0, Number(saved.get('volume', 0.45)))) || 0; this.failed = 0;
    const a = this.audio = new Audio(); a.preload = 'none';
    a.addEventListener('ended', () => this.step(1)); a.addEventListener('play', () => onChange()); a.addEventListener('pause', () => onChange()); a.addEventListener('playing', () => { this.failed = 0; });
    a.addEventListener('error', () => { if (a.getAttribute('src') && ++this.failed < this.songs.length) this.step(1); else onChange(); });
    // browsers only allow sound after the first click or key press
    const first = () => { if (!this.songs.length) return; removeEventListener('pointerup', first); removeEventListener('keydown', first); if (this.want) this.play(); };
    addEventListener('pointerup', first); addEventListener('keydown', first);
  }
  async load() { // songs can be added while the office is open
    try { const r = await fetch('/api/music'); const list = (await r.json()).songs || []; const now = this.songs[this.i]; this.songs = list; const k = list.indexOf(now); if (k >= 0) this.i = k; else { const s = list.indexOf(this.saved.get('song', '')); this.i = Math.max(0, s); } } catch { /* office server restarting */ }
    this.onChange();
  }
  get playing() { return !this.audio.paused; }
  get title() { return this.songs.length ? this.songs[this.i].replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ') : ''; }
  wire() {
    if (this.ctx) return; const c = this.ctx = new AudioContext(), raw = c.createMediaElementSource(this.audio), src = this.even = c.createGain(), out = this.out = c.createGain(), lim = c.createDynamicsCompressor(); out.gain.value = this.vol ** 1.6; out.connect(lim).connect(c.destination);
    const ear = this.ear = c.createAnalyser(); ear.fftSize = 4096; raw.connect(src); raw.connect(ear); const flat = c.createGain(); flat.gain.value = 0.4; src.connect(flat).connect(out); // a soft base everywhere, in stereo
    for (const p of this.spots) { const n = new PannerNode(c, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 1.6, rolloffFactor: 1.5, positionX: p.x, positionY: p.y, positionZ: p.z }); const g = c.createGain(); g.gain.value = 0.55; src.connect(n).connect(g).connect(out); }
  }
  // Quiet and loud songs end up about equally loud. Loudness is learned while a song plays and remembered.
  // A loud song is turned down right away; a quiet one is only turned up slowly, after a minute, so a soft intro does not fool it.
  level(song) { const [sum, n] = String(this.saved.get('loud-' + song, '0 0')).split(' ').map(Number); this.m = { song, sum: sum || 0, n: n || 0, last: 0 }; this.even.gain.setTargetAtTime(this.gain = this.wanted(), this.ctx.currentTime, 0.1); }
  wanted() { const { sum, n } = this.m; return n < 30 ? 1 : Math.min(Math.min(2.8, 1 + Math.max(0, n - 600) / 700), Math.max(0.4, 0.11 / Math.sqrt(sum / n))); }
  measure() {
    const m = this.m, now = this.ctx.currentTime; if (!m || !this.playing || now - m.last < 0.1) return; m.last = now;
    const x = this.buf ||= new Float32Array(this.ear.fftSize); this.ear.getFloatTimeDomainData(x); let q = 0; for (const v of x) q += v * v; q /= x.length;
    if (q < 1e-5) return; // silent parts do not count
    if (m.n >= 6000) { m.sum /= 2; m.n /= 2; } m.sum += q; m.n++;
    if (m.n % 20 === 0) { this.even.gain.setTargetAtTime(this.gain = this.wanted(), now, 2); this.saved.set('loud-' + m.song, m.sum.toFixed(5) + ' ' + m.n); }
  }
  async play() {
    if (!this.songs.length) return this.onChange(); this.want = true; this.saved.set('music', 'on'); this.wire(); if (this.ctx.state === 'suspended') await this.ctx.resume();
    const url = '/music/' + encodeURIComponent(this.songs[this.i]); if (this.audio.getAttribute('src') !== url) { this.audio.src = url; this.level(this.songs[this.i]); } this.saved.set('song', this.songs[this.i]);
    try { await this.audio.play(); } catch { /* skipped quickly, or not allowed yet */ } this.onChange();
  }
  toggle() { if (this.playing) { this.want = false; this.saved.set('music', 'off'); this.audio.pause(); } else this.play(); }
  step(n) { if (!this.songs.length) return; this.i = (this.i + n + this.songs.length) % this.songs.length; if (this.songs.length === 1) this.audio.currentTime = 0; this.play(); }
  volume(v) { this.vol = v; this.saved.set('volume', v); if (this.out) this.out.gain.setTargetAtTime(v ** 1.6, this.ctx.currentTime, 0.05); }
  hear(pos, quat) { // your ears: where you stand, turned the way you look
    if (!this.ctx) return; this.measure(); const L = this.ctx.listener, f = this.f ||= new THREE.Vector3(); f.set(0, 0, -1).applyQuaternion(quat); if (!L.positionX) return;
    L.positionX.value = pos.x; L.positionY.value = pos.y; L.positionZ.value = pos.z; L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; f.set(0, 1, 0).applyQuaternion(quat); L.upX.value = f.x; L.upY.value = f.y; L.upZ.value = f.z;
  }
}
