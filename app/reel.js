/* Reads MP4 and MOV files directly: sound from files of any size, quick exports, and lighter copies of big videos to edit with. Shares the editor's scope. */
const Reel = (() => {
  const no = t => { throw Error('reel: ' + t); }, hex = (n, k = 2) => n.toString(16).padStart(k, '0');

  /* ---------- the file ---------- */
  async function top(blob) { let p = 0, n = 0; while (p + 8 <= blob.size && n++ < 400) { const v = new DataView(await blob.slice(p, p + 16).arrayBuffer()); let s = v.getUint32(0), k = String.fromCharCode(v.getUint8(4), v.getUint8(5), v.getUint8(6), v.getUint8(7)); if (s == 1 && v.byteLength >= 16) s = v.getUint32(8) * 2 ** 32 + v.getUint32(12); else if (s == 0) s = blob.size - p; if (!/^[\w ]{4}$/.test(k) || s < 8) no('not an mp4'); if (k == 'moof') no('fragmented'); if (k == 'moov') { if (s > 2e8) no('index too big'); return new DataView(await blob.slice(p, p + s).arrayBuffer()); } p += s; } no('no index'); }
  const kids = (v, a, b) => { const o = []; while (a + 8 <= b) { let s = v.getUint32(a), h = 8; const k = String.fromCharCode(v.getUint8(a + 4), v.getUint8(a + 5), v.getUint8(a + 6), v.getUint8(a + 7)); if (s == 1) { s = v.getUint32(a + 8) * 2 ** 32 + v.getUint32(a + 12); h = 16; } if (s == 0) s = b - a; if (s < h || a + s > b) break; o.push({ k, a: a + h, b: a + s }); a += s; } return o; };
  const pick = (v, x, ...path) => { for (const k of path) { x = x && kids(v, x.a, x.b).find(q => q.k == k); } return x; };
  function table(v, st) {
    const g = k => pick(v, st, k), sz = g('stsz'), co = g('stco') || g('co64'), big = !g('stco'), sc = g('stsc'), ts = g('stts'), ct = g('ctts'), ss = g('stss'); if (!sz || !co || !sc || !ts) no('no samples');
    const same = v.getUint32(sz.a + 4), n = v.getUint32(sz.a + 8), size = new Float64Array(n), off = new Float64Array(n), dts = new Float64Array(n), cts = new Float64Array(n), len = new Float64Array(n), key = new Uint8Array(n); if (!n) no('no samples');
    for (let i = 0; i < n; i++) size[i] = same || v.getUint32(sz.a + 12 + i * 4); const nc = v.getUint32(co.a + 4), ns = v.getUint32(sc.a + 4); let i = 0, e = 0; for (let c = 0; c < nc && i < n; c++) { while (e + 1 < ns && v.getUint32(sc.a + 8 + (e + 1) * 12) <= c + 1) e++; let p = big ? v.getUint32(co.a + 8 + c * 8) * 2 ** 32 + v.getUint32(co.a + 12 + c * 8) : v.getUint32(co.a + 8 + c * 4); for (let q = v.getUint32(sc.a + 12 + e * 12); q-- && i < n; i++) { off[i] = p; p += size[i]; } } if (i < n) no('short index');
    let t = 0; i = 0; for (let k = 0, m = v.getUint32(ts.a + 4); k < m; k++) { const c = v.getUint32(ts.a + 8 + k * 8), d = v.getUint32(ts.a + 12 + k * 8); for (let q = 0; q < c && i < n; q++, i++) { dts[i] = t; len[i] = d; t += d; } } if (ct) { i = 0; for (let k = 0, m = v.getUint32(ct.a + 4); k < m; k++) { const c = v.getUint32(ct.a + 8 + k * 8), d = v.getInt32(ct.a + 12 + k * 8); for (let q = 0; q < c && i < n; q++, i++) cts[i] = d; } }
    if (ss) for (let k = 0, m = v.getUint32(ss.a + 4); k < m; k++) key[v.getUint32(ss.a + 8 + k * 4) - 1] = 1; else key.fill(1); return { n, size, off, dts, cts, len, key };
  }
  function vcodec(v, e, k) {
    const c = kids(v, e.a + 78, e.b), par = c.find(x => x.k == 'pasp'); if (par && v.getUint32(par.a) != v.getUint32(par.a + 4)) no('stretched pixels'); const box = n => c.find(x => x.k == n) || no('no setup'), raw = x => new Uint8Array(v.buffer.slice(v.byteOffset + x.a, v.byteOffset + x.b));
    if (/^avc[13]$/.test(k)) { const d = raw(box('avcC')); return { codec: k + '.' + hex(d[1]) + hex(d[2]) + hex(d[3]), description: d }; }
    if (/^(hvc1|hev1)$/.test(k)) { const d = raw(box('hvcC')), q = ((d[2] << 24 | d[3] << 16 | d[4] << 8 | d[5]) >>> 0); let r = 0; for (let i = 0; i < 32; i++) if (q >>> i & 1) r += 2 ** (31 - i); const con = [...d.slice(6, 12)]; while (con.length && !con.at(-1)) con.pop(); return { codec: `${k}.${['', 'A', 'B', 'C'][d[1] >> 6]}${d[1] & 31}.${r.toString(16)}.${d[1] & 32 ? 'H' : 'L'}${d[12]}${con.map(x => '.' + x.toString(16)).join('')}`, description: d }; }
    if (k == 'vp09') { const d = raw(box('vpcC')); return { codec: `vp09.${[d[4], d[5], d[6] >> 4].map(x => String(x).padStart(2, '0')).join('.')}` }; }
    if (k == 'av01') { const d = raw(box('av1C')); return { codec: `av01.${d[1] >> 5}.${String(d[1] & 31).padStart(2, '0')}${d[2] & 128 ? 'H' : 'M'}.${d[2] & 64 ? d[2] & 32 ? '12' : '10' : '08'}` }; } no('video kind ' + k);
  }
  function acodec(v, e, k) {
    const ch = v.getUint16(e.a + 16), sr = v.getUint32(e.a + 24) >>> 16; if (k == 'Opus') return { codec: 'opus', numberOfChannels: ch, sampleRate: 48000 }; if (k != 'mp4a') no('sound kind ' + k);
    for (let i = e.a + 20; i < e.b - 12; i++) if (v.getUint32(i) == 0x65736473) { let p = i + 8; const len = () => { let n = 0, b; do { b = v.getUint8(p++); n = n << 7 | b & 127; } while (b & 128); return n; }; while (p < e.b) { const tag = v.getUint8(p++), n = len(); if (tag == 3) { p += 2; const f = v.getUint8(p++); if (f & 128) p += 2; if (f & 64) p += 1 + v.getUint8(p); if (f & 32) p += 2; } else if (tag == 4) p += 13; else if (tag == 5) { const d = new Uint8Array(v.buffer.slice(v.byteOffset + p, v.byteOffset + p + n)); return { codec: 'mp4a.40.' + (d[0] >> 3), description: d, numberOfChannels: (d[1] >> 3 & 15) || ch, sampleRate: [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000][(d[0] & 7) << 1 | d[1] >> 7] || sr }; } else p += n; } } no('no sound setup');
  }
  /* gives the picture and sound tracks with every time in seconds, as a player would show them */
  async function open(blob) {
    const v = await top(blob), moov = { a: 8, b: v.byteLength }, mv = pick(v, moov, 'mvhd'), TS = mv ? v.getUint32(mv.a + (v.getUint8(mv.a) ? 20 : 12)) : 1000, out = { blob };
    for (const t of kids(v, moov.a, moov.b).filter(x => x.k == 'trak')) {
      const md = pick(v, t, 'mdia'), hd = pick(v, md, 'hdlr'), type = hd && v.getUint32(hd.a + 8), side = type == 0x76696465 ? 'video' : type == 0x736f756e ? 'audio' : ''; if (!side || out[side]) continue;
      try {
        const mh = pick(v, md, 'mdhd'), ts = v.getUint32(mh.a + (v.getUint8(mh.a) ? 20 : 12)), st = pick(v, md, 'minf', 'stbl'), sd = pick(v, st, 'stsd'), es = kids(v, sd.a + 8, sd.b); if (es.length != 1) no('mixed track'); const e = es[0], q = table(v, st), cfg = side == 'video' ? vcodec(v, e, e.k) : acodec(v, e, e.k); let lead = 0, skip = 0; const el = pick(v, t, 'edts', 'elst');
        if (el) { const V1 = v.getUint8(el.a), n = v.getUint32(el.a + 4); let p = el.a + 8, real = 0; for (let i = 0; i < n; i++) { const d = V1 ? v.getUint32(p) * 2 ** 32 + v.getUint32(p + 4) : v.getUint32(p), mt = V1 ? v.getInt32(p + 8) * 2 ** 32 + v.getUint32(p + 12) : v.getInt32(p + 4); p += V1 ? 20 : 12; if (mt < 0) { if (real) no('cut list'); lead += d / TS; } else { if (real++) no('cut list'); skip = mt / ts; } } }
        const at = new Float64Array(q.n); for (let i = 0; i < q.n; i++) at[i] = (q.dts[i] + q.cts[i]) / ts - skip + lead; const r = { n: q.n, size: q.size, off: q.off, key: q.key, at, len: q.len.map(x => x / ts), cfg };
        if (side == 'video') { const tk = pick(v, t, 'tkhd'), m = tk.a + (v.getUint8(tk.a) ? 52 : 40), a = v.getInt32(m) / 65536, b = v.getInt32(m + 4) / 65536, c = v.getInt32(m + 12) / 65536, d = v.getInt32(m + 16) / 65536; r.rot = a > .5 && d > .5 ? 0 : b > .5 && c < -.5 ? 90 : a < -.5 && d < -.5 ? 180 : b < -.5 && c > .5 ? 270 : no('flipped'); r.w = v.getUint16(e.a + 24); r.h = v.getUint16(e.a + 26); r.cfg = { ...cfg, codedWidth: r.w, codedHeight: r.h }; r.order = Array.from(at.keys()).sort((x, y) => at[x] - at[y]); r.times = Float64Array.from(r.order, i => at[i]); }
        out[side] = r;
      } catch (e) { out[side + 'No'] = e.message; }
    } return out;
  }
  /* reads ahead in big blocks, since one read for every frame is slow */
  const feeder = (blob, block = 4e6) => { let a = 0, d = null; return async (o, n) => { if (!d || o < a || o + n > a + d.length) { a = o; d = new Uint8Array(await blob.slice(o, o + Math.max(n, block)).arrayBuffer()); } return d.subarray(o - a, o - a + n); }; };

  /* ---------- pictures ---------- */
  const spot = (a, t) => { let l = 0, h = a.length - 1; while (l < h) { const m = l + h + 1 >> 1; a[m] <= t ? l = m : h = m - 1; } return l; };
  /* some files don't say which color standard they use, and the two readers then guess differently */
  async function recolor(f, mx) { const b = new Uint8Array(f.allocationSize()), layout = await f.copyTo(b), o = new VideoFrame(b, { format: f.format, codedWidth: f.visibleRect.width, codedHeight: f.visibleRect.height, displayWidth: f.displayWidth, displayHeight: f.displayHeight, timestamp: f.timestamp, layout, colorSpace: { primaries: mx, transfer: mx, matrix: mx, fullRange: false } }); f.close(); return o; }
  class Tape {
    constructor(r) { this.v = r.video; this.read = feeder(r.blob); this.pos = -1; this.got = []; this.img = null; this.want = -1; }
    static async on(r) { if (!r.video || !window.VideoDecoder) return null; for (const hw of ['no-preference', 'prefer-software']) try { const c = { ...r.video.cfg, hardwareAcceleration: hw }; if ((await VideoDecoder.isConfigSupported(c)).supported) { const t = new Tape(r); t.cfg = c; return t; } } catch (e) { } return null; }
    wake() { const f = this.up; this.up = null; f && f(); }
    fresh() { this.drop(); this.bad = null; this.ended = false; this.dec = new VideoDecoder({ output: f => { this.got.push(f); this.wake(); }, error: e => { this.bad = e; this.wake(); } }); this.dec.configure(this.cfg); }
    drop() { this.got.forEach(f => f.close()); this.got = []; try { this.dec && this.dec.state != 'closed' && this.dec.close(); } catch (e) { } this.dec = null; }
    close() { this.drop(); if (this.img) this.img.close(); this.img = null; this.want = -1; }
    /* the picture on screen at a moment */
    async at(t) {
      const v = this.v, k = spot(v.times, t + .0005); if (k == this.want && this.img) return this.img; const i = v.order[k], us = Math.round(v.at[i] * 1e6); let key = i; while (key > 0 && !v.key[key]) key--;
      if (!this.dec || this.dec.state == 'closed' || this.ended || k < this.want || key > this.pos) { this.fresh(); this.pos = key; } this.want = k; let idle = 0;
      for (;;) {
        if (this.bad) throw this.bad; while (this.got.length && this.got[0].timestamp < us - 1 && this.got.length > 1 && this.got[1].timestamp <= us + 1) this.got.shift().close(); const f = this.got[0]; if (f && (f.timestamp >= us - 1 || this.ended)) { this.got.shift(); const was = this.img; this.img = this.v.mx ? await recolor(f, this.v.mx) : f; if (was) was.close(); return this.img; }
        if (this.ended) { if (this.img) return this.img; throw Error('no picture'); }
        if (this.pos >= v.n) { this.ended = true; await this.dec.flush(); continue; }
        if (this.dec.decodeQueueSize < 5 && (this.pos <= i + 5 || idle > 2)) { const p = this.pos++; this.dec.decode(new EncodedVideoChunk({ type: v.key[p] ? 'key' : 'delta', timestamp: Math.round(v.at[p] * 1e6), data: await this.read(v.off[p], v.size[p]) })); if (this.pos < v.n && this.dec.decodeQueueSize < 5 && this.pos <= i + 5) continue; }
        const was = this.got.length; await new Promise(r => { this.up = r; setTimeout(r, 30); }); idle = this.got.length == was ? idle + 1 : 0; if (idle > 400) throw Error('stuck');
      }
    }
  }
  const turned = (f, rot, box) => { if (!rot) return f; const W = f.displayWidth, H = f.displayHeight, s = rot % 180; box.width = s ? H : W; box.height = s ? W : H; const g = box.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.translate(box.width / 2, box.height / 2); g.rotate(rot * Math.PI / 180); g.drawImage(f, -W / 2, -H / 2); return box; };

  /* ---------- sound ---------- */
  async function hear(r, dur, say) {
    const a = r.audio; if (!a || !window.AudioDecoder || !(await AudioDecoder.isConfigSupported(a.cfg)).supported) return null; const read = feeder(r.blob); let rate = 0, D = null, bad = null; const long = dur > 600;
    const dec = new AudioDecoder({ error: e => bad = e, output: x => { if (!D) { rate = x.sampleRate; D = Array.from({ length: long ? 1 : Math.min(2, x.numberOfChannels) }, () => new Float32Array(Math.ceil(dur * rate) + 1)); } const p = Math.round(x.timestamp / 1e6 * rate), n = x.numberOfFrames, t = new Float32Array(n), mix = long && x.numberOfChannels > 1; for (let c = 0; c < (mix ? 2 : D.length); c++) { x.copyTo(t, { planeIndex: c, format: 'f32-planar' }); const o = D[mix ? 0 : c]; for (let i = Math.max(0, -p); i < n && p + i < o.length; i++) mix ? o[p + i] += t[i] / 2 : o[p + i] = t[i]; } x.close(); } });
    dec.configure(a.cfg); for (let i = 0; i < a.n && !bad; i++) { dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(a.at[i] * 1e6), data: await read(a.off[i], a.size[i]) })); if (dec.decodeQueueSize > 60) { say && say(i / a.n); await new Promise(r => setTimeout(r)); while (dec.decodeQueueSize > 30 && !bad) await new Promise(r => setTimeout(r, 2)); } } if (bad) throw bad; await dec.flush(); dec.close(); if (!D) return null; const b = new AudioBuffer({ length: D[0].length, sampleRate: rate, numberOfChannels: D.length }); D.forEach((d, i) => b.copyToChannel(d, i)); return b;
  }

  /* ---------- trusting it ---------- */
  /* before Exo relies on its own reader for a file, it checks that both show the same pictures */
  const gray = e => { const c = gray.c ||= Object.assign(document.createElement('canvas'), { width: 32, height: 18 }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(e, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 18).data, o = []; for (let i = 0; i < d.length; i += 4) o.push(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11); return o; };
  const tapes = m => m.tape !== undefined ? Promise.resolve(m.tape) : m.trying ||= tapes1(m).then(t => { m.trying = null; return m.tape = t; });
  async function tapes1(m) {
    if (m.kind != 'video' || !m.file) return null;
    try { m.reel ||= await open(m.file); const r = m.reel, t = await Tape.on(r); if (!t) return null; const e = document.createElement('video'); e.muted = true; e.preload = 'auto'; e.src = m.url; await new Promise((y, x) => { e.onloadeddata = y; e.onerror = x; setTimeout(x, 8000); }); const box = new OffscreenCanvas(2, 2), v = r.video; let ok = false, best = null;
      for (const mx of [null, 'bt709', 'smpte170m']) { v.mx = mx; t.close(); let far = 0; for (const q of [.13, .52, .87]) { const w = e.duration * q, k = spot(v.times, w), mid1 = (v.times[k] + (v.times[k + 1] ?? v.times[k] + .02)) / 2; await seekTo(e, mid1); const f = turned(await t.at(mid1), v.rot, box), W = f.displayWidth || f.width, H = f.displayHeight || f.height; if (Math.abs(W / H - e.videoWidth / e.videoHeight) > .01) { far = 99; break; } const a = gray(e), b = gray(f); far = Math.max(far, a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length); } if (!best || far < best[1] - .15) best = [mx, far]; if (far < .8 || far > 40) break; } ok = best[1] < 4; v.mx = best[0];
      t.close(); e.removeAttribute('src'); e.load(); if (!ok) return null;
      return { a: await Tape.on(r), b: await Tape.on(r), boxA: new OffscreenCanvas(2, 2), boxB: new OffscreenCanvas(2, 2) }; } catch (e) { console.info('Exo reads this file the slower way:', m.name, e.message || e); } return null;
  }
  const rest1 = m => { m.xa = m.xb = m.mixa = m.mixb = null; if (m.tape) { m.tape.a.close(); m.tape.b.close(); } };
  /* used while exporting: puts the right picture in place, by whichever way works for the file */
  async function grab(m, which, t, rv, mix) {
    const el = which == 'b' ? m.el2 : m.el, x = 'x' + which;
    if (mix && m.tape && !rv) try { const v = m.reel.video, k = spot(v.times, t + .0005), b = m['mix' + which] ||= { k: -9, c: [0, 1, 2].map(() => document.createElement('canvas')) }, get = async (i, c) => { const q = Math.min(v.n - 1, i), f = turned(await m.tape[which].at(v.times[q] + .0005), v.rot, m.tape[which == 'b' ? 'boxB' : 'boxA']), W = f.displayWidth || f.width, H = f.displayHeight || f.height; if (c.width != W || c.height != H) { c.width = W; c.height = H; } c.getContext('2d').drawImage(f, 0, 0, W, H); }; if (k != b.k) { if (k == b.k + 1) b.c.push(b.c.shift()), b.c.splice(1, 0, b.c.pop()); else await get(k, b.c[0]); await get(k + 1, b.c[1]); b.k = k; } const o = b.c[2], g = (o.width = b.c[0].width, o.height = b.c[0].height, o.getContext('2d')), p = k + 1 < v.n ? clamp((t - v.times[k]) / (v.times[k + 1] - v.times[k]), 0, 1) : 0; g.drawImage(b.c[0], 0, 0); if (p > .02) { g.globalAlpha = p; g.drawImage(b.c[1], 0, 0); g.globalAlpha = 1; } m[x] = o; return; } catch (e) { console.warn(e); }
    if (m.tape && !rv) try { m[x] = turned(await m.tape[which].at(Math.min(t, m.dur)), m.reel.video.rot, m.tape[which == 'b' ? 'boxB' : 'boxA']); return; } catch (e) { console.warn(e); rest1(m); m.tape = null; await original(m); } m[x] = null; await seekTo(el, t);
  }

  /* ---------- lighter copies ---------- */
  const SIDE = 720, DB2 = new Promise(r => { try { const q = indexedDB.open('exo-light', 1); q.onupgradeneeded = () => q.result.createObjectStore('l', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = () => r(null); } catch (e) { r(null); } });
  const keep = async (mode, f) => { const d = await DB2; if (!d) return null; return new Promise(r => { const t = d.transaction('l', mode), q = f(t.objectStore('l')); t.oncomplete = () => r(q.result); t.onerror = t.onabort = () => r(null); }); };
  const allowed = () => localStorage.getItem('exo-light') != 'off';
  let busy = null, line = [], tell = '';
  const quiet = () => playing || rec || $('dlg') && $('dlg').open && /render|export/i.test($('dlg').className);
  /* changes wait their turn, so an export can never catch a half-finished one */
  const swap = (m, url) => m.turn = (m.turn || Promise.resolve()).catch(() => { }).then(() => swap1(m, url));
  async function swap1(m, url) { if (m.on1 == url || rec && url != m.url) return; while (playing) await new Promise(r => setTimeout(r, 400)); for (const e of [m.el, m.el2]) { const t = e.currentTime; e.src = url; await new Promise((r, x) => { const o = setTimeout(x, 15000), done = () => { clearTimeout(o); e.removeEventListener('loadeddata', done); r(); }; e.addEventListener('loadeddata', done); e.addEventListener('error', () => x(Error('light copy')), { once: true }); e.load(); }); e.currentTime = t; } m.on1 = url; dirty = true; }
  const original = m => m.url ? swap(m, m.url) : 0;
  async function wear(m, blob) { m.light = blob; m.lurl = URL.createObjectURL(blob); try { await swap(m, m.lurl); } catch (e) { m.light = null; await swap(m, m.url).catch(() => { }); keep('readwrite', t => t.delete(m.id)); } }
  async function light(m, say, stop) {
    const r = m.reel ||= await open(m.file), v = r.video; if (!v) no(r.videoNo || 'no picture'); if (!await tapes(m)) no('needs the slower way'); const t = await Tape.on(r); const side = v.rot % 180, W0 = side ? v.h : v.w, H0 = side ? v.w : v.h, k = Math.min(1, SIDE / Math.min(W0, H0)), w = Math.round(W0 * k / 2) * 2, h = Math.round(H0 * k / 2) * 2, fps = Math.round(1 / (v.len[v.n >> 1] || 1 / 30)); let pickd = null;
    for (const [c, n, mp4] of [['avc1.640028', 'avc', 1], ['avc1.4d0028', 'avc', 1], ['avc1.42002a', 'avc', 1], ['vp8', 'V_VP8', 0], ['vp09.00.40.08', 'V_VP9', 0]]) { for (const hw of ['prefer-hardware', 'no-preference']) { const q = { codec: c, width: w, height: h, bitrate: Math.round(w * h * Math.min(60, fps) * .11), framerate: Math.min(120, fps), latencyMode: 'realtime', hardwareAcceleration: hw, ...(mp4 ? { avc: { format: 'avc' } } : {}) }; try { if ((await VideoEncoder.isConfigSupported(q)).supported) { pickd = [q, n, mp4]; break; } } catch (e) { } } if (pickd) break; } if (!pickd) no('cannot encode');
    const [q, n, mp4] = pickd, L = mp4 ? Mp4Muxer : WebMMuxer, sr = 48000, ch = m.buf ? m.buf.numberOfChannels : 0, ac1 = { codec: 'opus', sampleRate: sr, numberOfChannels: ch || 1, bitrate: 128000 }, snd = ch && window.AudioEncoder && (await AudioEncoder.isConfigSupported(ac1)).supported, target = new L.ArrayBufferTarget, mux = new L.Muxer({ target, video: { codec: n, width: w, height: h, frameRate: fps }, ...(snd ? { audio: { codec: mp4 ? 'opus' : 'A_OPUS', sampleRate: sr, numberOfChannels: ch } } : {}), firstTimestampBehavior: 'offset', ...(mp4 ? { fastStart: 'in-memory' } : {}) }); let bad = null;
    const ve = new VideoEncoder({ output: (c, i) => mux.addVideoChunk(c, i), error: e => bad = e }); ve.configure(q); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { alpha: false }), box = new OffscreenCanvas(2, 2); let ok = true, i = 0, any = 0;
    try {
      if (snd) { let b = m.buf; if (b.sampleRate != sr) { const o = new OfflineAudioContext(ch, Math.ceil(b.duration * sr), sr), s = o.createBufferSource(); s.buffer = b; s.connect(o.destination); s.start(); b = await o.startRendering(); } const ae = new AudioEncoder({ output: (c, i) => mux.addAudioChunk(c, i), error: e => bad = e }); ae.configure(ac1); const N = 9600; for (let p = 0; p < b.length && !bad; p += N) { const n = Math.min(N, b.length - p), d = new Float32Array(n * ch); for (let c = 0; c < ch; c++) d.set(b.getChannelData(c).subarray(p, p + n), c * n); const x = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(p / sr * 1e6), data: d }); ae.encode(x); x.close(); if (ae.encodeQueueSize > 40) await new Promise(r => setTimeout(r, 1)); } await ae.flush(); ae.close(); }
      for (; i < v.n; i++) { if (stop()) { ok = false; break; } if (bad) throw bad; while (quiet() && !stop()) await new Promise(r => setTimeout(r, 300)); const at = v.times[i]; if (at < -.001) continue; const f = await t.at(at); g.drawImage(turned(f, v.rot, box), 0, 0, w, h); const x = new VideoFrame(c, { timestamp: any++ ? Math.round(at * 1e6) : 0, duration: Math.round((v.len[v.order[i]] || .033) * 1e6) }); ve.encode(x, { keyFrame: any == 1 || i % Math.max(8, Math.round(fps / 2)) == 0 }); x.close(); while (ve.encodeQueueSize > 4 && !bad) await new Promise(r => setTimeout(r, 1)); if (i % 12 == 0) { say(i / v.n); await new Promise(r => setTimeout(r)); } }
      if (ok) { await ve.flush(); if (bad) throw bad; mux.finalize(); }
    } finally { t.close(); try { ve.state != 'closed' && ve.close(); } catch (e) { } } return ok ? new Blob([target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }) : null;
  }
  const heavy = m => { const w = m.el.videoWidth, h = m.el.videoHeight, v = m.reel && m.reel.video; return Math.min(w, h) > 1100 || v && w * h * (v.n / m.dur) > 1920 * 1080 * 45 || v && /^h/.test(v.cfg.codec) && Math.min(w, h) > 900; };
  const show = t => { if (t == tell) return; tell = t; const e = $('light1'); if (e) { e.hidden = !t; e.firstChild.textContent = t; } };
  async function work() { if (busy) return; while (line.length) { const { m, done } = line.shift(); if (M[m.id] != m || m.light) { done && done(false); continue; } busy = { m, stop: false }; const j = busy; let b = null; try { b = await light(m, p => show(`Making a lighter copy of ${m.name}, ${Math.round(p * 100)}%`), () => j.stop || M[m.id] != m); if (b) { show(''); await wear(m, b); await keep('readwrite', t => t.put({ id: m.id, blob: b, size: m.file.size })); } } catch (e) { console.info('No lighter copy for', m.name, e.message || e); } busy = null; show(''); done && done(!!b); } }
  const queue = m => new Promise(done => { line.push({ m, done }); work(); });

  /* one sharp picture from the originals, for saved frames and thumbnails */
  async function sharp(f) { const s = cur(), l = [], st = starts(s); s.clips.forEach((c, i) => { if (T >= st[i] - .01 && T <= st[i] + c.dur + .01 && M[c.src].kind == 'video') l.push([M[c.src], 'a', vt(c, clamp(T - st[i], 0, c.dur))]); }); s.over.forEach(o => { if (T >= o.start && T <= o.start + o.dur && M[o.src].kind == 'video') l.push([M[o.src], 'b', vt(o, T - o.start)]); }); const v = [...new Set(l.map(x => x[0]))].filter(m => m.light); if (!v.length) return f(); await api.fresh(v); for (const x of l) if (x[0].light) await grab(...x); try { return f(); } finally { api.back(v); } }

  /* every video that comes in */
  const in0 = ingest; ingest = async function (f, id, name) {
    const m = await in0(f, id, name); if (m.kind != 'video') return m; m.file = f; m.url = m.el.src; m.on1 = m.url; m.ar = m.el.videoWidth / m.el.videoHeight; m.px = [m.el.videoWidth, m.el.videoHeight];
    try { m.reel = await open(f); } catch (e) { m.reel = null; }
    if (!m.px[0]) { const v = m.reel && m.reel.video, h = v && /^h/.test(v.cfg.codec); if (v || m.reel && m.reel.videoNo) { delete M[id]; throw Object.assign(Error(h ? 'This computer can\'t show HEVC video. On an iPhone, open Settings, Camera, Formats and pick Most Compatible, then film again.' : `This computer can't show the picture in ${f.name}`), { exo: 1 }); } }
    if (!m.data) { let b = null; try { if (m.reel && m.reel.audio) b = await hear(m.reel, m.dur, p => show(`Reading the sound of ${name}, ${Math.round(p * 100)}%`)); else if (!m.reel && f.size < 9e8) b = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await f.arrayBuffer()); } catch (e) { console.info('No sound for', name, e.message || e); } show(''); if (b) { m.data = b.getChannelData(0); m.sr = b.sampleRate; m.buf = b; } }
    keep('readonly', t => t.get(id)).then(l => { if (l && l.size == f.size) return wear(m, l.blob); if (allowed() && m.reel && m.reel.video && heavy(m)) queue(m); }); return m;
  };
  const sh0 = shape; window.shapeOf = sh0; const fg0 = forget; forget = async function (id) { const r = await fg0(id); if (!M[id]) keep('readwrite', t => t.delete(id)); return r; };

  /* ---------- controls ---------- */
  const size = m => { const s = Math.min(...(m.px || [0])); return s >= 2000 ? '4K' : s >= 1400 ? '1440p' : ''; };
  const lib0 = library; library = function () { lib0(); const B = $('binbody'); if (bin != 'media' || !B) return; B.querySelectorAll('[data-media]').forEach(e => { const m = M[e.dataset.media]; if (m && m.mine && m.kind == 'video') { const s = e.querySelector('small'); if (s) s.textContent += (size(m) ? ', ' + size(m) : '') + (m.light ? ', light copy on' : ''); } }); const p = document.createElement('p'); p.id = 'light1'; p.className = 'light1'; p.innerHTML = '<span></span><button class="btn">Stop</button>'; p.hidden = !tell; p.firstChild.textContent = tell; p.lastChild.onclick = () => { line = []; if (busy) busy.stop = true; show(''); }; const g = B.querySelector('.item'); g ? g.parentNode.before(p) : B.append(p); };
  async function byHand() { const c = target(), m = c && M[c.src]; if (!m || m.kind != 'video') return toast('Pick a video clip first'); if (!m.file) return; if (m.light) return toast('This video already has a lighter copy'); toast('Making a lighter copy. Keep editing.'); goBin('media'); toast(await queue(m) ? 'The lighter copy is ready. Exports still use the original.' : 'Exo couldn\'t make a lighter copy of this file'); library(); }
  function flip() { const on = allowed(); localStorage.setItem('exo-light', on ? 'off' : 'on'); if (on) { line = []; if (busy) busy.stop = true; for (const m of Object.values(M)) if (m.light) { original(m); m.light = null; } keep('readwrite', t => t.clear()); } else for (const m of Object.values(M)) if (m.file && m.reel && m.reel.video && !m.light && heavy(m)) queue(m); library(); toast(on ? 'Lighter copies are off. Exo edits with your original files.' : 'Lighter copies are on for big videos'); }
  window.moreCmds.push(['Make a lighter copy of this video', 'proxy smooth playback lag laggy slow choppy 4k performance', byHand, 'speed'], ['Turn lighter copies on or off', 'proxy performance smooth 4k storage', flip, 'speed']);
  HELP.unshift([/lag|chopp|slow playback|stutter|freez|prox(y|ies)|smooth(er)? playback/, 'Big 4K videos get a lighter copy on their own, so editing stays smooth. Exports always use your original. For any other video, press Ctrl K and type lighter copy.']);
  const api = { open, Tape, tapes, grab, rest: rest1, hear, light, queue, turned, heavy, original, spot, fresh: async l => { for (const m of l) if (!await tapes(m)) await original(m); }, sharp, back: l => { for (const m of l) { rest1(m); if (m.light && m.on1 != m.lurl) swap(m, m.lurl).catch(() => { }); } } };
  return api;
})();
window.Reel = Reel;
