/* Smart tools: captions from speech, cutting people out, hiding faces, following, steadying, keeping people in frame,
   and recording the screen or camera. Everything here runs on this computer. Shares the editor's scope. */
const Smart = (() => {
  /* ---------- one long job at a time, with a way out ---------- */
  const bar = document.createElement('div'); bar.id = 'job'; bar.hidden = true; bar.setAttribute('role', 'status');
  bar.innerHTML = '<span></span><progress max="1" value="0"></progress><button class="btn">Cancel</button>'; $('view').append(bar);
  let now = null; const queue = [];
  bar.querySelector('button').onclick = () => { if (now) now.stop = true; queue.length = 0; bar.querySelector('span').textContent = 'Stopping'; };
  function job(label, run) { return new Promise(done => { queue.push({ label, run, done }); if (!now) next(); }); }
  async function next() {
    const j = now = queue.shift(); if (!j) { bar.hidden = true; return; }
    j.say = (t, v) => { bar.querySelector('span').textContent = t; if (v == null) bar.querySelector('progress').removeAttribute('value'); else bar.querySelector('progress').value = v; };
    bar.hidden = false; j.say(j.label, 0); let out = null;
    try { out = await j.run(j); } catch (e) { if (!j.stop) { console.warn(e); toast(e && e.exo ? e.message : 'That didn\'t work. Try it again.'); } }
    j.done(out); now = null; next();
  }
  const fail = m => Object.assign(Error(m), { exo: 1 });
  const rest = () => new Promise(r => setTimeout(r));

  /* ---------- finding people and faces ---------- */
  let eyes = null, loading = null, blind = false;
  function look() {
    return loading ||= (async () => {
      const u = p => new URL(p, document.baseURI).href, V = await import(u('lib/ai/vision.js'));
      const set = { wasmLoaderPath: u('lib/ai/vision-wasm.js'), wasmBinaryPath: u('lib/ai/vision.wasm') }, get = async p => { const r = await fetch(u(p)); if (!r.ok) throw Error(p); return new Uint8Array(await r.arrayBuffer()); };
      const face = await V.FaceDetector.createFromOptions(set, { baseOptions: { modelAssetBuffer: await get('models/face.tflite'), delegate: 'CPU' }, runningMode: 'IMAGE', minDetectionConfidence: .5 });
      const seg = await V.ImageSegmenter.createFromOptions(set, { baseOptions: { modelAssetBuffer: await get('models/seg.tflite'), delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
      eyes = { face, seg }; blind = false; dirty = true; return eyes;
    })().catch(e => { loading = null; blind = true; console.warn(e); throw fail('This tool needs the Windows app or the Exo website.'); });
  }
  const small = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [sq, sg] = small(256, 256), [mk, mg] = small(256, 256), mpx = mg.createImageData(256, 256);
  function personMask(src) {
    sg.clearRect(0, 0, 256, 256); sg.drawImage(src, 0, 0, 256, 256); let ok = false;
    eyes.seg.segment(sq, r => { const m = r.confidenceMasks[0].getAsFloat32Array(), d = mpx.data; for (let i = 0; i < m.length; i++) { const k = clamp((m[i] - .42) / .45, 0, 1); d[i * 4 + 3] = k * k * (3 - 2 * k) * 255; } ok = true; });
    if (ok) mg.putImageData(mpx, 0, 0); return ok;
  }
  const [fq, fg] = small(256, 256);
  /* Looks at the whole picture, then closer at overlapping squares, so small faces count too. Boxes are 0 to 1. */
  function faces(src) {
    const W = src.width || src.videoWidth, H = src.height || src.videoHeight, side = Math.min(W, H), long = Math.max(W, H), spots = [[0, 0, long]], out = [];
    if (long > side * 1.1) { const n = Math.ceil(long / side) + 1; for (let i = 0; i < n; i++) { const o = (long - side) * i / (n - 1); spots.push(W > H ? [o, 0, side] : [0, o, side]); } }
    for (const [f, n] of [[.55, 2]]) for (let i = 0; i < n + 1; i++) { const s = side * f, o = (long - s) * i / n; for (const v of [0, side - s]) spots.push(W > H ? [o, v, s] : [v, o, s]); }
    for (const [x, y, s] of spots) {
      fg.fillStyle = '#000'; fg.fillRect(0, 0, 256, 256); fg.drawImage(src, x, y, s, s, 0, 0, 256, 256);
      for (const d of eyes.face.detect(fq).detections) { if (s < long && d.categories[0] && d.categories[0].score < .62) continue; const b = d.boundingBox; out.push({ x: (x + b.originX / 256 * s) / W, y: (y + b.originY / 256 * s) / H, w: b.width / 256 * s / W, h: b.height / 256 * s / H, p: d.categories[0] ? d.categories[0].score : .5 }); }
    }
    const keep = []; out.sort((a, b) => b.p - a.p);
    for (const a of out) if (!keep.some(b => { const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), i = ix * iy; return i > .3 * Math.min(a.w * a.h, b.w * b.h); })) keep.push(a);
    return keep;
  }

  /* ---------- drawing with them ---------- */
  const at2 = (r, t, k) => { const a = r[k]; if (!a || !a.length) return 0; const q = clamp((t - r.t0) * r.f, 0, a.length - 1), i = Math.floor(q); return a[i] + ((a[i + 1] ?? a[i]) - a[i]) * (q - i); };
  /* frames are whole: the correction has to belong to the exact frame on screen */
  const snap2 = (r, t, k) => { const a = r[k]; return a[clamp(Math.floor((t - r.t0) * r.f + .02), 0, a.length - 1)] || 0; };
  const shown = (m, t) => { const e = m.el; if (m.kind != 'video' || !e) return t; if (!playing || rec) return Math.abs(e.currentTime - t) < .25 ? e.currentTime : t; if (!e._watch && e.requestVideoFrameCallback) { e._watch = 1; const on = (n, d) => { e._mt = d.mediaTime; e.requestVideoFrameCallback(on); }; e.requestVideoFrameCallback(on); } return e._mt != null && Math.abs(e._mt - t) < .25 ? e._mt + .002 : t; };
  const last = {};
  function seenFaces(c, t, b) {
    const was = last[c.id], l = faces(b); let out = l;
    if (was && Math.abs(t - was.t) < .5) for (const f of was.l) if (t - f.t < .6 && t >= f.t && !l.some(x => Math.hypot(x.x + x.w / 2 - f.x - f.w / 2, x.y + x.h / 2 - f.y - f.h / 2) < (x.w + f.w) * .9)) out.push(f);
    for (const f of out) f.t ??= t; last[c.id] = { t, l: out }; return out;
  }
  function baFace(g, x, y, r) { const q = g.createRadialGradient(x - r * .3, y - r * .45, r * .1, x, y, r * 1.1); q.addColorStop(0, '#ffc4f6'); q.addColorStop(.4, '#df78ea'); q.addColorStop(1, '#a53cc4'); g.fillStyle = q; g.beginPath(); g.ellipse(x, y, r * 1.06, r, 0, 0, 7); g.fill(); g.fillStyle = '#260d33'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * r * .34, y - r * .05, r * .15, r * .2, 0, 0, 7); g.fill(); } g.fillStyle = '#fff'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * r * .34 + r * .05, y - r * .12, r * .06, 0, 7); g.fill(); } g.strokeStyle = '#260d33'; g.lineWidth = r * .09; g.lineCap = 'round'; g.beginPath(); g.arc(x, y + r * .2, r * .25, .3, 2.84); g.stroke(); }
  function hide(g, b, c, t, w, h) {
    for (const f of seenFaces(c, t, b)) {
      const k = (c.hs || 100) / 100, cx = (f.x + f.w / 2) * w, cy = (f.y + f.h * .44) * h, rx = f.w * w * .72 * k, ry = f.h * h * .86 * k, R = Math.max(rx, ry);
      if (c.hf == 'ba') { baFace(g, cx, cy, R * 1.02); continue; }
      g.save(); g.beginPath(); if (c.hf == 'bar') g.rect(cx - rx, cy - ry * .42, rx * 2, ry * .52); else g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.clip();
      if (c.hf == 'bar') { g.fillStyle = '#000'; g.fillRect(cx - rx, cy - ry, rx * 2, ry * 2); }
      else { const n = c.hf == 'pixel' ? 9 : 6, [q, G] = tiny; q.width = n; q.height = n; G.imageSmoothingEnabled = true; G.imageSmoothingQuality = 'high'; G.drawImage(b, cx - rx, cy - ry, rx * 2, ry * 2, 0, 0, n, n); g.imageSmoothingEnabled = c.hf != 'pixel'; g.drawImage(q, cx - rx, cy - ry, rx * 2, ry * 2); }
      g.restore();
    }
  }
  const tiny = small(9, 9), CUT = { clear: 'Nothing', blur: 'Blurred', color: 'A color' };
  const p0 = paint;
  paint = function (g, c, lt, w, h, m = M[c.src], raw) {
    if (!raw || !(c.cut || c.hf || c.sy || c.rf) || m.kind == 'sticker') return p0(g, c, lt, w, h, m, raw);
    const t = vt(c, lt); let d = c;
    if (c.rf && !c.ft) { const A = shape(m), a = w / h, v = Math.min(1, a / A), u = Math.min(1, A / a), f = (k, n) => n > .999 ? null : (clamp(at2(c.rf, t, k) / 100 - n / 2, 0, 1 - n) / (1 - n) * 2 - 1) * 100; d = { ...c, fx: f('x', v) ?? c.fx, fy: f('y', u) ?? c.fy }; }
    const body = G => { if (!c.sy) return p0(G, d, lt, w, h, m, raw); const A = shape(m), dw = c.ft ? Math.min(w, h * A) : Math.max(w, h * A), dh = dw / A, z = c.sy.z || 1.1, t1 = shown(m, t); G.save(); G.translate(w / 2, h / 2); G.scale(z, z); G.translate(snap2(c.sy, t1, 'x') / 1000 * dw * (c.fh ? -1 : 1), snap2(c.sy, t1, 'y') / 1000 * dh * (c.fv ? -1 : 1)); G.rotate(snap2(c.sy, t1, 'a') / 1000 * (c.fh ? -1 : 1)); G.translate(-w / 2, -h / 2); p0(G, d, lt, w, h, m, raw); G.restore(); };
    if (!c.cut && !c.hf) return body(g);
    const b = FX.buf('smart', w, h), B = b.getContext('2d'); B.clearRect(0, 0, b.width, b.height); body(B);
    if (!eyes) { if (!blind) look().catch(() => { }); if (c.hf) { if (CF) g.filter = `blur(${Math.round(w / 18)}px)`; g.drawImage(b, 0, 0); g.filter = 'none'; } else g.drawImage(b, 0, 0); return; }
    if (c.hf) hide(B, b, c, t, w, h);
    if (!c.cut || !personMask(b)) return void g.drawImage(b, 0, 0);
    const k = c.cb || (c.start == null ? 'blur' : 'clear');
    if (k == 'blur') { g.save(); if (CF) g.filter = `blur(${Math.round(w / 300 * (c.cs || 6))}px)`; g.drawImage(b, -w * .03, -h * .03, w * 1.06, h * 1.06); g.restore(); }
    else if (k[0] == '#') { g.fillStyle = k; g.fillRect(0, 0, w, h); } else if (M[k]) drawSrc(g, M[k], t, w, h);
    const q = FX.buf('smart2', w, h), Q = q.getContext('2d'); Q.clearRect(0, 0, q.width, q.height); Q.imageSmoothingQuality = 'high'; Q.drawImage(mk, 0, 0, w, h); Q.globalCompositeOperation = 'source-in'; Q.drawImage(b, 0, 0); Q.globalCompositeOperation = 'source-over';
    if (c.ol) { g.save(); g.shadowColor = c.ol; g.shadowBlur = 0; const r = Math.min(w, h) * .008; for (let i = 0; i < 12; i++) { g.shadowOffsetX = Math.cos(i / 12 * 6.283) * r; g.shadowOffsetY = Math.sin(i / 12 * 6.283) * r; g.drawImage(q, 0, 0); } g.restore(); }
    g.drawImage(q, 0, 0);
  };
  const uses = s => [...s.clips, ...s.over].some(c => c.cut || c.hf);
  const step0 = stepFilm; stepFilm = async function (...a) { if (uses(S)) { $('dmsg').textContent = 'Getting the smart tools ready'; await look(); } return step0(...a); };

  /* ---------- reading a clip one picture at a time, without disturbing the player ---------- */
  const plainClip = c => c && M[c.src] && M[c.src].kind == 'video' && c.fz == null && !c.rp && !c.rv;
  async function reader(m) { const e = document.createElement('video'); e.muted = true; e.preload = 'auto'; e.src = m.url || m.el.currentSrc || m.el.src; await new Promise((r, x) => { e.onloadeddata = r; e.onerror = x; }); return { el: e, to: t => seekTo(e, t), end() { e.removeAttribute('src'); e.load(); } }; }
  const gray = (g, w, h) => { const d = g.getImageData(0, 0, w, h).data, o = new Float32Array(w * h); for (let i = 0, j = 0; i < o.length; i++, j += 4) o[i] = d[j] * .3 + d[j + 1] * .59 + d[j + 2] * .11; return o; };
  const smooth = (a, s) => { const r = Math.ceil(s * 2.5), k = []; for (let i = -r; i <= r; i++) k.push(Math.exp(-i * i / (2 * s * s))); return a.map((_, i) => { let v = 0, n = 0; for (let j = -r; j <= r; j++) { const q = clamp(i + j, 0, a.length - 1); v += a[q] * k[j + r]; n += k[j + r]; } return v / n; }); };
  const bend = (l, c, r) => { const d = l - 2 * c + r; return d > 1e-6 ? clamp((l - r) / (2 * d), -.5, .5) : 0; };

  /* ---------- steady ---------- */
  function shift(A, B, w, h) {/* how the picture moved from A to B: x, y and turn, from many small patches */
    const P = 24, R = 11, v = [];
    for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 6; gx++) {
      const x0 = Math.round(R + 1 + gx * (w - P - 2 * R - 2) / 5), y0 = Math.round(R + 1 + gy * (h - P - 2 * R - 2) / 3); let m = 0, s = 0; for (let y = 0; y < P; y += 2) for (let x = 0; x < P; x += 2) { const q = A[(y0 + y) * w + x0 + x]; m += q; s += q * q; } const n = P * P / 4; if (s / n - (m / n) ** 2 < 12) continue;
      const cost = (dx, dy) => { let c = 0; for (let y = 0; y < P; y += 2) { let i = (y0 + y) * w + x0, j = (y0 + y + dy) * w + x0 + dx; for (let x = 0; x < P; x += 2) c += Math.abs(A[i + x] - B[j + x]); } return c; };
      let best = 1e12, bx = 0, by = 0; for (let dy = -10; dy <= 10; dy += 2) for (let dx = -10; dx <= 10; dx += 2) { const c = cost(dx, dy) + (Math.abs(dx) + Math.abs(dy)) * .5; if (c < best) { best = c; bx = dx; by = dy; } }
      const cx = bx, cy = by; for (let dy = cy - 1; dy <= cy + 1; dy++) for (let dx = cx - 1; dx <= cx + 1; dx++) { const c = cost(dx, dy); if (c < best) { best = c; bx = dx; by = dy; } }
      v.push([x0 + P / 2 - w / 2, y0 + P / 2 - h / 2, bx + bend(cost(bx - 1, by), best, cost(bx + 1, by)), by + bend(cost(bx, by - 1), best, cost(bx, by + 1))]);
    }
    if (v.length < 4) return [0, 0, 0]; const mid = k => v.map(q => q[k]).sort((a, b) => a - b)[v.length >> 1]; let mx = mid(2), my = mid(3); const ok = v.filter(q => Math.hypot(q[2] - mx, q[3] - my) < 2.2); if (ok.length < 4) return [mx, my, 0];
    mx = ok.reduce((a, q) => a + q[2], 0) / ok.length; my = ok.reduce((a, q) => a + q[3], 0) / ok.length; let n = 0, d = 0; for (const q of ok) { n += q[0] * (q[3] - my) - q[1] * (q[2] - mx); d += q[0] ** 2 + q[1] ** 2; } return [mx, my, clamp(n / d, -.05, .05)];
  }
  /* frames per second, and when the first frame starts, read from the file while it plays a moment */
  const pace1 = e => new Promise(done => { const l = [], end = () => { e.pause(); clearTimeout(o); const d = l.slice(1).map((x, i) => x - l[i]).filter(x => x > .002).sort((a, b) => a - b); let f = d.length > 4 ? 1 / d[Math.floor(d.length * .4)] : 30; const near = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60].find(x => Math.abs(x - f) < x * .012); f = clamp(near || f, 8, 120); const r = l.length ? l[0] * f : 0; done({ f, p: (r - Math.round(r)) / f }); }, o = setTimeout(end, 4000); if (!e.requestVideoFrameCallback) return end(); const on = (n, d) => { l.push(d.mediaTime); l.length > 24 ? end() : e.requestVideoFrameCallback(on); }; e.requestVideoFrameCallback(on); e.currentTime = 0; e.play().catch(end); });
  /* 29.97 and 30 look the same up close, so check where frames land far into the file */
  async function sure(v, q, dur) { const near = [23.976, 24, 29.97, 30, 59.94, 60].filter(x => Math.abs(x - q.f) < .1), e = v.el; if (near.length < 2 || !e.requestVideoFrameCallback) return; const at = []; for (const k of [.41, .67, .83, .95]) { const got = new Promise(r => { e.requestVideoFrameCallback((n, d) => r(d.mediaTime)); setTimeout(r, 700); }); await v.to(dur * k); const t = await got; if (t) at.push(t - q.p); } const off1 = x => at.reduce((a, t) => a + Math.abs(t * x - Math.round(t * x)), 0); near.sort((a, b) => off1(a) - off1(b)); q.f = near[0]; }
  const STEADY = { soft: ['Smooth', .7], strong: ['Very smooth', 1.8], lock: ['Like a tripod', 0] };
  async function steady(id, how = 'soft') {
    const c = find(S, id); if (!plainClip(c)) return toast('Pick a normal video clip, without a speed curve or reverse'), false;
    const m = M[c.src], len = c.dur * c.speed; let t0 = c.in, f, n;
    const r = await job('Steadying the shot', async j => {
      const v = await reader(m), w = 192, h = Math.round(192 / shape(m) / 2) * 2, [k, g] = small(w, h), P = [[0, 0, 0]]; let was = null;
      try { const q = await pace1(v.el); await sure(v, q, m.dur); f = q.f; while (len * f > 3600) f /= 2; t0 = Math.floor((c.in - q.p) * q.f + .02) / q.f + q.p; n = Math.max(2, Math.ceil((c.in + len - t0) * f) + 1); for (let i = 0; i < n; i++) { if (j.stop) return null; await v.to(clamp(t0 + i / f + .3 / q.f, 0, m.dur - .005)); g.drawImage(v.el, 0, 0, w, h); const a = gray(g, w, h); if (was) { const [x, y, q] = shift(was, a, w, h), z = P[P.length - 1]; P.push([z[0] + x / w, z[1] + y / h, z[2] + q]); } was = a; if (i % 4 == 0) { j.say('Steadying the shot', i / n); await rest(); } } } finally { v.end(); }
      const lim = .09, out = {}; let big = 0; ['x', 'y', 'a'].forEach((key, q) => { const a = P.map(p => p[q]), s = how == 'lock' ? a.map(() => a.reduce((x, y) => x + y, 0) / a.length) : smooth(a, STEADY[how][1] * f); out[key] = a.map((p, i) => { const e = clamp(s[i] - p, q == 2 ? -.07 : -lim, q == 2 ? .07 : lim); big = Math.max(big, Math.abs(e) * (q == 2 ? .6 : 1)); return Math.round(e * 1e4) / 10; }); });
      return { t0: +t0.toFixed(4), f: +f.toFixed(4), z: +(1 + 2 * big + .012).toFixed(3), h: how, ...out };
    });
    if (!r) return false; if (!find(S, id)) return false; edit(s => { find(s, id).sy = r; }); sidebar(); toast('Steady now. It\'s zoomed in ' + Math.round((r.z - 1) * 100) + '% to hide the edges.'); return true;
  }

  /* ---------- keep people in frame ---------- */
  async function reframe(id) {
    const c = find(S, id); if (!plainClip(c)) return toast('Pick a normal video clip, without a speed curve or reverse'), false; await look().catch(e => { toast(e.message); throw e; });
    const m = M[c.src], len = c.dur * c.speed, f = Math.min(5, 1500 / len), n = Math.max(2, Math.ceil(len * f) + 1);
    const r = await job('Finding people', async j => {
      const v = await reader(m), h = 360, w = Math.round(h * shape(m)), [k, g] = small(w, h), X = [], Y = []; let hit = 0;
      try { for (let i = 0; i < n; i++) { if (j.stop) return null; await v.to(Math.min(c.in + i / f, m.dur - .02)); g.drawImage(v.el, 0, 0, w, h); const l = faces(k); let x = null, y; if (l.length) { const was = X.length ? X[X.length - 1] : 50, b = l.reduce((a, q) => { const s = q => q.w * q.h * (1 - Math.min(.7, Math.abs((q.x + q.w / 2) * 100 - was) / 100)); return s(q) > s(a) ? q : a; }); x = (b.x + b.w / 2) * 100; y = (b.y + b.h * .9) * 100; } else if (personMask(k)) { const d = mg.getImageData(0, 0, 256, 256).data; let a = 0, sx = 0, sy = 0; for (let q = 0; q < 65536; q += 3) { const p = d[q * 4 + 3]; if (p > 100) { a++; sx += q & 255; sy += q >> 8; } } if (a > 350) { x = sx / a / 2.56; y = sy / a / 2.56; } } if (x != null) hit++; X.push(x ?? (X.length ? X[X.length - 1] : null)); Y.push(y ?? (Y.length ? Y[Y.length - 1] : null)); j.say('Finding people', i / n); await rest(); } } finally { v.end(); }
      if (hit < n * .1) throw fail('Exo couldn\'t find a person in this clip'); const fill = a => { const q = a.find(x => x != null); return smooth(a.map(x => x ?? q), .7 * f).map(x => Math.round(x * 10) / 10); };
      return { t0: +c.in.toFixed(3), f: +f.toFixed(3), x: fill(X), y: fill(Y) };
    });
    if (!r || !find(S, id)) return false; edit(s => { const o = find(s, id); o.rf = r; o.ft = undefined; }); sidebar(); toast('The picture now follows the person'); return true;
  }

  /* ---------- follow: stick a text, sticker or blur to something that moves ---------- */
  async function follow(id) {
    const o = find(S, id), k = kind(S, id); if (!o || !'to'.includes(k)) return toast('Pick a text, sticker or overlay first'), false;
    const st = starts(S), a0 = k == 't' ? tStart(S, o) : o.start, a1 = a0 + o.dur, i = at(S, clamp(T, a0 + .01, a1 - .01)), c = S.clips[i], T0 = clamp(T, Math.max(a0, st[i]) + .01, Math.min(a1, st[i] + c.dur) - .01);
    if (!plainClip(c)) return toast('The clip underneath has to be a normal video'), false; if (T0 != T) { seek(T0); frame(); } const b = boxes.find(b => b.id == id); if (!b) return toast('Move to where you can see it first'), false;
    const m = M[c.src], [A, B] = S.aspect.split(':').map(Number), w = A >= B ? 320 : 180, h = Math.round(w * B / A), sx = w / cv.width, sh1 = k == 'o' ? pose0(o, T - o.start) : { x: 0, y: 0 }, old = trail(o) || [0, 0], cx = (b.x + b.w / 2) * sx + sh1.x * w, cy = (b.y + b.h / 2) * sx + sh1.y * h, R = Math.round(clamp(Math.min(b.w, b.h) * sx * (k == 't' ? 1 : .5), 9, 30)), f = 15, from = Math.max(a0, st[i]), to = Math.min(a1, st[i] + c.dur), lo = Math.round((from - T0) * f), hi = Math.round((to - T0) * f);
    const r = await job('Following it', async j => {
      const v = await reader(m), [q, g] = small(w, h), m2 = { ...m, el: v.el }, bare = { ...c, hf: undefined, cut: undefined, fxs: undefined, mb: undefined }; let lost = 0, seen = 0; const total1 = hi - lo + 1;
      const shot = async n => { const lt = clamp(T0 + n / f - st[i], 0, c.dur - .02); await v.to(vt(c, lt)); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); paint(g, bare, lt, w, h, m2, 1); return gray(g, w, h); };
      const px = (I, x, y) => I[clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1)], cutp = (I, x, y) => { const o = []; for (let v1 = -R; v1 <= R; v1 += 2) for (let u = -R; u <= R; u += 2) o.push(px(I, x + u, y + v1)); const n = o.length, mn = o.reduce((a, b) => a + b, 0) / n; let s = 0; for (let i = 0; i < n; i++) { o[i] -= mn; s += o[i] * o[i]; } const sd = Math.sqrt(s) + 1e-3; return o.map(x => x / sd); }, dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
      const P = {}; P[0] = [cx, cy];
      try {
        const first = await shot(0), T1 = cutp(first, cx, cy); let flatness = 0; for (let y = -R; y <= R; y += 2) for (let x = -R; x <= R; x += 2) flatness += Math.abs(px(first, cx + x, cy + y) - px(first, cx, cy)); if (flatness / ((R + 1) ** 2) < 1.5) throw fail('There\'s nothing clear enough to follow there. Put it on something with an edge or detail.');
        for (const dir of [1, -1]) { let x = cx, y = cy, vx = 0, vy = 0, tpl = T1, gone = 0;
          for (let n = dir; dir > 0 ? n <= hi : n >= lo; n += dir) { if (j.stop) return null; const I = await shot(n), S1 = Math.round(Math.min(40, 13 + gone * 3)); let best = -2, bx = x, by = y; const px0 = x + vx, py0 = y + vy, test = (X, Y) => { if (X < 0 || Y < 0 || X >= w || Y >= h) return -2; const s = dot(tpl, cutp(I, X, Y)) - Math.hypot(X - px0, Y - py0) * .004; if (s > best) { best = s; bx = X; by = Y; } return s; };
            for (let dy = -S1; dy <= S1; dy += 3) for (let dx = -S1; dx <= S1; dx += 3) test(Math.round(px0) + dx, Math.round(py0) + dy); const ax = bx, ay = by; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx || dy) test(ax + dx, ay + dy);
            if (best > .55) { const s = (X, Y) => -dot(tpl, cutp(I, X, Y)), e = s(bx, by), nx = bx + bend(s(bx - 1, by), e, s(bx + 1, by)), ny = by + bend(s(bx, by - 1), e, s(bx, by + 1)); vx = gone ? 0 : vx * .4 + (nx - x) * .6; vy = gone ? 0 : vy * .4 + (ny - y) * .6; x = nx; y = ny; gone = 0; seen++; if (best > .8) { const N = cutp(I, x, y); tpl = tpl.map((p, i) => p * .9 + N[i] * .06 + T1[i] * .04); } } else { gone++; lost++; vx *= .5; vy *= .5; }
            P[n] = [x, y]; if (n % 3 == 0) { j.say('Following it', Object.keys(P).length / total1); await rest(); } } }
      } finally { v.end(); }
      const X = [], Y = []; for (let n = lo; n <= hi; n++) { const p = P[n] || P[0]; X.push((p[0] - cx) / w * 100); Y.push((p[1] - cy) / h * 100); } const t1 = clamp(T0 + lo / f - st[i], 0, c.dur), R1 = a => smooth(a, .7).map(x => Math.round(x * 100) / 100);
      return { tr: { src: c.src, t0: +vt(c, t1).toFixed(3), f: +(f / c.speed).toFixed(4), x: R1(X), y: R1(Y) }, ok: seen / Math.max(1, seen + lost) };
    });
    if (!r || !find(S, id)) return false; edit(s => { const q = find(s, id); q.tr2 = r.tr; const X = k == 't' ? 'dx' : 'x', Y = k == 't' ? 'dy' : 'y'; q[X] = (q[X] || 0) + old[0]; q[Y] = (q[Y] || 0) + old[1]; }); sidebar(); toast(r.ok > .85 ? 'It follows along now. Play it to check.' : 'It follows along, but lost sight of it for a moment. Play it to check.'); return true;
  }
  function trail(o) { const r = o.tr2; if (!r || !r.x) return null; const s = cur(); if (!s.clips.length) return null; const i = at(s, T), c = s.clips[i]; if (!c || c.src != r.src) return null; const t = vt(c, T - starts(s)[i]); return [at2(r, t, 'x'), at2(r, t, 'y')]; }
  const pose0 = posed; posed = function (c, lt, d) { const p = pose0(c, lt, d), q = c.tr2 && trail(c); if (q) { p.x += q[0] / 100; p.y += q[1] / 100; } return p; };
  const text0 = text; text = function (g, t, k, w, h) { const q = t.tr2 && trail(t); return text0(g, q ? { ...t, dx: (t.dx || 0) + q[0], dy: (t.dy || 0) + q[1] } : t, k, w, h); };

  /* ---------- hearing what's said ---------- */
  const LANG = { en: 'English', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', it: 'Italian', nl: 'Dutch', pl: 'Polish', ru: 'Russian', uk: 'Ukrainian', tr: 'Turkish', ar: 'Arabic', hi: 'Hindi', id: 'Indonesian', vi: 'Vietnamese', ja: 'Japanese', ko: 'Korean', zh: 'Chinese' };
  const opt = Object.assign({ lang: 'en', best: false, look: 'Pop' }, mem('exo-hear', {})); if (!LANG[opt.lang]) opt.lang = 'en';
  const model = () => `onnx-community/whisper-${opt.best || opt.lang != 'en' ? 'base' : 'tiny'}${opt.lang == 'en' ? '.en' : ''}_timestamped`, size = () => opt.best || opt.lang != 'en' ? 77 : 41;
  let ear = null, askN = 0; const waiting = {};
  function listen(sound, say) {
    if (!ear) { try { ear = new Worker('hear.js', { type: 'module' }); } catch (e) { throw fail('This tool needs the Windows app or the Exo website.'); } ear.onmessage = ({ data: d }) => { const w = waiting[d.id]; if (!w) return; if (d.got != null || d.ready) return w.say(d); delete waiting[d.id]; d.bad ? w.no(Error(d.bad)) : w.ok(d); }; ear.onerror = () => { ear = null; for (const k in waiting) { waiting[k].no(fail('This tool needs the Windows app or the Exo website.')); delete waiting[k]; } }; }
    return new Promise((ok, no) => { const id = ++askN; let late; /* a download that stops moving for a minute is given up on */ const alive = d => { clearTimeout(late); if (!d || !d.ready) late = setTimeout(() => { delete waiting[id]; ear && ear.terminate(); ear = null; no(fail('The speech tool stopped downloading. Check your internet and try again.')); }, 60000); }; waiting[id] = { ok: d => { clearTimeout(late); ok(d); }, no: e => { clearTimeout(late); no(e.exo ? e : /backend|wasm|imported module/i.test(e.message) ? fail('The speech tool couldn\'t start on this computer.') : /429/.test(e.message) ? fail('The download server is busy. Try again in a few minutes.') : /fetch|network|load/i.test(e.message) ? fail('The speech tool couldn\'t be downloaded. Check your internet and try again.') : e); }, say: d => { alive(d); if (!now || !now.stop) say(d); } }; alive(); ear.postMessage({ id, model: model(), sound, lang: LANG[opt.lang].toLowerCase(), en: toEn }, [sound.buffer]); });
  }
  /* words per file, in the file's own time, so moving and cutting clips never spoils them */
  const words = {}; let toEn = false; const wkey = src => src + '|' + opt.lang + (opt.best ? '+' : '') + (toEn ? '>en' : '');
  function pcm16(m, a, b) { const n = Math.max(1, Math.floor((b - a) * 16000)), o = new Float32Array(n), k = m.sr / 16000, d = m.data, half = Math.max(1, Math.round(k / 2)); for (let i = 0; i < n; i++) { const p = Math.round((a + i / 16000) * m.sr); let s = 0, c = 0; for (let q = -half; q < half; q++) { const v = d[p + q]; if (v !== undefined) { s += v; c++; } } o[i] = c ? s / c : 0; } return o; }
  const level = (d, i, n) => { let s = 0; for (let k = i; k < i + n && k < d.length; k++) s += d[k] * d[k]; return Math.sqrt(s / n); };
  async function hearFile(src, a, b, j) {
    const key = wkey(src), have = words[key]; if (have && have.a <= a + .05 && have.b >= b - .05) return have.l; const m = M[src]; if (!m || !m.data) return [];
    const pcm = pcm16(m, a, b), W = 800, L = []; for (let i = 0; i < pcm.length; i += W) L.push(level(pcm, i, W)); const top = [...L].sort((x, y) => x - y)[Math.floor(L.length * .95)] || 0, quiet = Math.max(.0015, top * .06), out = []; let p = 0;
    while (p < L.length) {/* skip silence, then take up to 28 seconds and stop at the quietest moment */
      while (p < L.length && L[p] < quiet) p++; if (p >= L.length) break; p = Math.max(0, p - 4); let e = Math.min(L.length, p + 560); if (e < L.length) { let best = e; for (let q = p + 300; q < e; q++) if (L[q] < L[best]) best = q; e = best; } let z = e; while (z > p && L[z - 1] < quiet) z--; z = Math.min(L.length, z + 6);
      if (z - p > 4) { if (j.stop) return null; const s0 = p * .05, piece = pcm.slice(p * W, z * W), peak = piece.reduce((x, v) => Math.max(x, Math.abs(v)), 0); if (peak > .002 && peak < .5) for (let i = 0; i < piece.length; i++) piece[i] *= .7 / peak;
        const r = await listen(piece, d => j.say(d.ready ? 'Listening' : `Downloading the speech tool, ${Math.round(d.got / 1e6)} of ${Math.round(Math.max(d.of, size() * 1e6) / 1e6)} MB`, d.ready ? p / L.length : d.got / Math.max(d.of, size() * 1e6))); if (j.stop) return null; const end = (z - p) * .05;
        for (const [w, x, y] of r.words) { const t = w.replace(/\[[^\]]*\]|\([^)]*\)|[♪♫]/g, '').trim(); if (!t) continue; const lo = clamp(x ?? 0, 0, end), hi = clamp(y ?? lo + .3, lo + .08, end + .1); if (/^[,.!?;:%…'’]+$/.test(t) && out.length) { out[out.length - 1].w += t; continue; } out.push({ w: t, a: +(a + s0 + lo).toFixed(2), b: +(a + s0 + hi).toFixed(2), n: !/^\s/.test(w) && out.length ? 1 : 0 }); }
        j.say('Listening', z / L.length); }
      p = Math.max(e, p + 1);
    }
    words[key] = { a, b, l: out }; if (api.onheard) api.onheard(key, words[key]); return out;
  }
  const talkers = s => { const o = [], st = starts(s); s.clips.forEach((c, i) => { const m = M[c.src]; if (m && m.kind == 'video' && m.data && !c.mt && !c.rv && c.fz == null && (c.vol ?? 100) > 4) o.push({ c, at: st[i], m }); }); for (const a of s.audio) { const m = M[a.src]; if (m && m.data && m.mine && !m.fx && (m.voice || !m.beat)) o.push({ c: a, at: a.start, m }); } for (const c of s.over) { const m = M[c.src]; if (m && m.kind == 'video' && m.data && !c.mt && !c.rv && c.fz == null && (c.vol ?? 100) > 4) o.push({ c, at: c.start, m }); } return o; };
  const spans = s => { const need = {}; for (const { c } of talkers(s)) { const e = c.in + c.dur * (c.speed || 1), n = need[c.src] ||= [1e9, 0]; n[0] = Math.min(n[0], c.in); n[1] = Math.max(n[1], e); } return need; };
  const unheard = s => { const n = spans(s); return Object.keys(n).filter(k => { const h = words[wkey(k)]; return !h || h.a > n[k][0] + .35 || h.b < n[k][1] - .35; }); };
  function said(s) { const out = []; for (const { c, at: a0 } of talkers(s)) { const h = words[wkey(c.src)]; if (!h) continue; const sp = c.speed || 1, end = c.in + c.dur * sp; for (const w of h.l) { const mid = (w.a + w.b) / 2; if (mid < c.in || mid > end) continue; out.push({ w: w.w, n: w.n, a: a0 + Math.max(0, w.a - c.in) / sp, b: a0 + Math.min(c.dur * sp, w.b - c.in) / sp, src: c.src, sa: w.a, sb: w.b, id: c.id }); } } return out.sort((x, y) => x.a - y.a); }
  /* every word said in the film, in the film's time */
  async function script(s, j) {
    const need = spans(s); for (const src in need) if (await hearFile(src, Math.max(0, need[src][0] - .3), Math.min(M[src].dur, need[src][1] + .3), j) == null) return null;
    return said(s);
  }
  const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
  function lines1(l, max) { const g = []; let c = null; for (const w of l) { const cj = CJK.test(w.w), add = c ? c.t + (cj || w.n ? '' : ' ') + w.w : w.w; if (!c || w.a - c.b > .55 || add.length > (cj ? max / 2 : max) || /[.!?。！？]$/.test(c.t) && c.t.length > 3) { c = { t: w.w, a: w.a, b: w.b, k: [0] }; c.a0 = w.a; g.push(c); } else { if (!cj && !w.n) c.k.push(+(w.a - c.a0).toFixed(2)); c.t = add; c.b = Math.max(c.b, w.b); } } g.forEach((c, i) => { const n = g[i + 1], end = n ? n.a : 1e9; c.b = Math.min(end - .01, Math.max(c.b + .12, c.a + .35)); if (n && n.a - c.b < .25) c.b = n.a - .01; }); return g; }
  async function captions(o = {}) {
    if (!S.clips.length) return toast('Add a video first'), false; if (!talkers(S).length) return toast('There\'s no video with sound to listen to yet'), false; if (locked()) return false;
    if (window.Words) await Words.recall(); toEn = opt.tr && opt.lang != 'en'; let l; try { l = await job('Listening', j => script(S, j)); } finally { toEn = false; } if (!l) return false; const um = o.ums ? l : l.filter(w => !/^(um+|uh+|erm?|hmm+|mm+)[.,!?]*$/i.test(w.w)); if (!um.length) return toast('Exo didn\'t hear any words'), false;
    const look1 = o.look || opt.look, g = lines1(um, look1 == 'Pop' ? 20 : 42); let n = 0; edit(s => { s.titles = s.titles.filter(t => !t.cap); const st = starts(s), e = total(s); for (const c of g) { if (c.a >= e - .1) continue; const i = at(s, c.a + .001); s.titles.push({ id: 'cap' + n++, cap: 1, text: c.t, on: s.clips[i].id, off: Math.max(0, c.a - st[i]), dur: +Math.max(.2, Math.min(c.b, e) - c.a).toFixed(3), style: look1, wt: c.k }); } });
    bin = 'caps'; library(); render(); toast(`${n} caption${n == 1 ? '' : 's'} added. Check the spelling of names.`); return true;
  }

  /* ---------- recording the screen and camera ---------- */
  let taking = null; const pill = document.createElement('div'); pill.id = 'recbar'; pill.hidden = true; pill.innerHTML = '<i></i><span>0:00</span><button class="solid">Stop</button>'; document.body.append(pill); pill.querySelector('button').onclick = () => taking && taking.stop();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function count() { const d = document.createElement('div'); d.id = 'count'; document.body.append(d); for (const n of [3, 2, 1]) { d.textContent = n; d.classList.remove('go'); void d.offsetWidth; d.classList.add('go'); await wait(800); } d.remove(); }
  async function capture(what) {
    if (taking || locked()) return; if (!navigator.mediaDevices || !window.MediaRecorder) return toast('Recording isn\'t available here'); let scr = null, cam = null, mic1 = null; const shut = () => [scr, cam, mic1].forEach(s => s && s.getTracks().forEach(t => t.stop()));
    try { if (what != 'cam') scr = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true }); } catch (e) { return e.name == 'NotAllowedError' ? 0 : toast('Exo couldn\'t record the screen here'); }
    try { if (what != 'screen') cam = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } }); } catch (e) { shut(); return toast('Exo couldn\'t use the camera. Check that it\'s plugged in and allowed.'); }
    try { mic1 = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { toast('Recording without a microphone'); }
    play(false); await count(); ctxOn(); const mixd = ac.createMediaStreamDestination(); let any = 0; for (const s of [scr, mic1]) if (s && s.getAudioTracks().length) { ac.createMediaStreamSource(s).connect(mixd); any = 1; }
    const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)), one = (st, snd) => { const parts = [], r = new MediaRecorder(new MediaStream([...st.getVideoTracks(), ...(snd && any ? mixd.stream.getAudioTracks() : [])]), { mimeType: type, videoBitsPerSecond: 8e6 }); r.ondataavailable = e => e.data.size && parts.push(e.data); r.start(1000); return { r, done: new Promise(z => { r.onstop = () => z(new Blob(parts, { type: type.split(';')[0] })); }) }; };
    const a = scr && one(scr, true), b = cam && one(cam, !scr), t0 = Date.now(), tick = setInterval(() => { const s = (Date.now() - t0) / 1000 | 0; pill.querySelector('span').textContent = `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; }, 250);
    pill.querySelector('span').textContent = '0:00'; pill.hidden = false; await new Promise(z => { taking = { stop: z }; for (const s of [scr, cam]) if (s) s.getVideoTracks()[0].onended = z; }); clearInterval(tick); pill.hidden = true; taking = null; [a, b].forEach(x => x && x.r.state != 'inactive' && x.r.stop()); const A = a && await a.done, B = b && await b.done; shut();
    const n = Object.values(M).filter(m => /^(Screen|Camera) \d+$/.test(m.name)).length + 1, ext = type.includes('mp4') ? 'mp4' : 'webm', put = (blob, name, then) => take([new File([blob], `${name} ${n}.${ext}`, { type: blob.type })], then); let main = null;
    if (A && A.size) await put(A, 'Screen', id => { add(id, S.clips.length); main = id; }); if (B && B.size) await put(B, 'Camera', id => { if (!main) return add(id, S.clips.length); const c = S.clips.at(-1), s0 = starts(S).at(-1); addOver(id, s0); edit(s => { const o = find(s, sel); if (o) Object.assign(o, { start: s0, dur: Math.min(c.dur, M[id].dur), x: 86, y: 80, size: 20, mk: 'circle', cr: undefined, bw: 4, mt: 1 }); }); seek(s0 + .1); render(); });
    if (main || B) toast('Your recording is on the timeline');
  }
  const recMenu = e => { const b = e && e.currentTarget, r = b ? b.getBoundingClientRect() : { left: innerWidth / 2 - 100, bottom: 120 }; menu([['Screen', () => capture('screen')], ['Camera', () => capture('cam')], ['Screen with my camera in the corner', () => capture('both')], ['Just my voice', () => record()]], r.left, r.bottom + 4, b || undefined); };
  const rb = document.createElement('button'); rb.id = 'rec1'; rb.className = 'btn'; rb.innerHTML = '<i></i>Record'; rb.title = 'Record your screen, camera or voice'; rb.onclick = recMenu; $('imp').after(rb);

  /* ---------- where it all shows up ---------- */
  const row = (k, l, sub, on) => `<label class="tg"><span>${l}${sub ? `<small>${sub}</small>` : ''}</span><input type="checkbox" data-sm="${k}"${on ? ' checked' : ''}></label>`, sel1 = (k, l, o, v) => `<div class="row"><label for="sm-${k}">${l}</label><select id="sm-${k}" data-sms="${k}">${Object.entries(o).map(([a, n]) => `<option value="${a}"${a == v ? ' selected' : ''}>${n}</option>`).join('')}</select></div>`;
  function cutPanel(c, k) { const m = M[c.src]; if (!m || m.kind == 'sticker' || m.live) return ''; const g = {}; for (const id in M) if (id.startsWith('g-') && id != 'g-green') g[id] = M[id].name; const b = c.cb || (k == 'v' ? 'blur' : 'clear');
    return `<section data-smart="cut"><h4>People</h4>${row('cut', 'Remove the background', 'No green screen needed. Works on people.', c.cut)}${c.cut ? sel1('cb', 'Put behind them', { blur: 'The same place, blurred', ...(k == 'o' ? { clear: 'Nothing, see-through' } : {}), '#000000': 'Black', '#ffffff': 'White', '#00b140': 'Green', own: 'My own color', ...g }, b[0] == '#' && !['#000000', '#ffffff', '#00b140'].includes(b) ? 'own' : b) + (b == 'blur' ? `<div class="sl"><label for="sm-cs">Blur</label><input id="sm-cs" type="range" min="1" max="16" value="${c.cs || 6}" data-k="cs"><output>${c.cs || 6}</output></div>` : '') + (b[0] == '#' ? `<div class="row"><label for="sm-cc">Color</label><input type="color" id="sm-cc" data-k="cb" value="${b}"></div>` : '') + row('ol', 'Outline around them', '', c.ol) + (c.ol ? `<div class="row"><label for="sm-ol">Outline color</label><input type="color" id="sm-ol" data-k="ol" value="${c.ol}"></div>` : '') : ''}${row('hf', 'Hide faces', 'Finds and covers every face it can see.', c.hf)}${c.hf ? sel1('hf', 'Cover with', { blur: 'Blur', pixel: 'Pixels', bar: 'Black bar', ba: 'Ba' }, c.hf) + `<div class="sl"><label for="sm-hs">Size</label><input id="sm-hs" type="range" min="60" max="180" value="${c.hs || 100}" data-k="hs"><output>${c.hs || 100}</output></div><p class="sub">Watch it through before you share it. It can miss a face that's turned away, far off or in the dark.</p>` : ''}</section>`; }
  const camPanel = (c, k) => plainClip(c) ? `<section data-smart="cam"><h4>Camera fixes</h4><div class="row"><span>Steady a shaky shot</span><select data-sms="sy" aria-label="Steady a shaky shot"><option value="">Off</option>${Object.entries(STEADY).map(([q, v]) => `<option value="${q}"${c.sy && c.sy.h == q ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></div>${row('rf', 'Keep the person in frame', 'Good when you turn a wide video tall.', c.rf)}</section>` : '';
  const followPanel = o => `<section data-smart="follow"><h4>Follow something</h4><p class="sub">${o.tr2 ? 'It moves with what\'s under it.' : 'Put it over something that moves, then press Follow. It sticks to it.'}</p><div class="acts"><button class="btn" data-sma="follow">${o.tr2 ? 'Follow again from here' : 'Follow'}</button>${o.tr2 ? '<button class="btn" data-sma="nofollow">Stop following</button>' : ''}</div></section>`;
  const side0 = sidebar; sidebar = function () {
    side0(); const o = sel && find(cur(), sel); if (!o || picks.size > 1) return; const k = kind(cur(), o.id), B = $('sidebody'), put = h => h && B.insertAdjacentHTML('beforeend', h);
    if (k == 't') { if (!o.cap && !B.querySelector('[data-smart]')) { const on = B.querySelector('[data-ttab][aria-pressed=true],[data-ttab][aria-selected=true]'); if (!on || on.dataset.ttab == 'move') put(followPanel(o)); } return; }
    if (!'vo'.includes(k)) return; const t = B.querySelector('[data-stab][aria-selected=true],[data-stab][aria-pressed=true]'), tab = t ? t.dataset.stab : 'basic';
    if (tab == 'cut') { const h = cutPanel(o, k); if (h) { const f = B.querySelector('section'); f ? f.insertAdjacentHTML('beforebegin', h) : put(h); } } if (tab == 'basic') put(camPanel(o, k)); if (tab == 'motion' && k == 'o') put(followPanel(o));
  };
  const each = f => edit(s => { const l = picks.size > 1 ? [...picks] : [sel]; for (const id of l) { const c = find(s, id); if (c) f(c, kind(s, id)); } });
  $('sidebody').addEventListener('change', e => { const a = e.target.dataset.sm, b = e.target.dataset.sms, v = e.target.value, on = e.target.checked; if (!a && !b) return; if (P) { locked(); return sidebar(); }
    if (a == 'cut') { each(c => { c.cut = on ? 1 : undefined; }); if (on) look().catch(x => toast(x.message)); } if (a == 'hf') { each(c => { c.hf = on ? 'blur' : undefined; }); if (on) look().catch(x => toast(x.message)); } if (a == 'ol') each(c => { c.ol = on ? '#ffffff' : undefined; });
    if (a == 'rf') { if (on) { const id = sel; reframe(id).catch(() => { }).then(() => sidebar()); return; } each(c => { c.rf = undefined; }); } if (b == 'cb') each(c => { c.cb = v == 'own' ? '#bda6ff' : v; }); if (b == 'hf') each(c => { c.hf = v; }); if (b == 'sy') { if (v) { steady(sel, v).then(ok => ok || sidebar()); return; } each(c => { c.sy = undefined; }); } sidebar(); });
  $('sidebody').addEventListener('click', e => { const b = e.target.closest('[data-sma]'); if (!b) return; if (b.dataset.sma == 'follow') follow(sel); else { each(c => { c.tr2 = undefined; }); sidebar(); } });
  const cap0 = window.capsPanel; window.capsPanel = capsPanel = function (B) { cap0(B); B.insertAdjacentHTML('afterbegin', `<div class="hearbox"><b>From speech</b><p class="sub">Exo listens to your video and writes the captions, timed to every word.</p><label>Spoken language<select data-h="lang">${Object.entries(LANG).map(([k, n]) => `<option value="${k}"${k == opt.lang ? ' selected' : ''}>${n}</option>`).join('')}</select></label><label>Style<select data-h="look"><option value="Pop"${opt.look == 'Pop' ? ' selected' : ''}>Big, lights up each word</option><option value="Caption"${opt.look == 'Caption' ? ' selected' : ''}>Simple lines at the bottom</option></select></label>${opt.lang == 'en' ? `<label class="tg"><span>More accurate, slower</span><input type="checkbox" data-h="best"${opt.best ? ' checked' : ''}></label>` : `<label class="tg"><span>Translate to English</span><input type="checkbox" data-h="tr"${opt.tr ? ' checked' : ''}></label>`}<button class="solid" data-h="go">Make captions</button><p class="sub">The first time, it downloads ${size()} MB. After that it works offline. Your sound stays on this computer.</p></div><h3 class="grp">Or paste the words</h3>`); };
  $('binbody').addEventListener('change', e => { const k = e.target.dataset.h; if (!k) return; opt[k] = e.target.type == 'checkbox' ? e.target.checked : e.target.value; keep('exo-hear', opt); library(); });
  $('binbody').addEventListener('click', e => { if (e.target.closest('[data-h=go]')) captions(); });

  /* ---------- the same for Ba and for the finder ---------- */
  const todo = (s, k, id, v) => { (s.todo ||= []).push([k, id || '', v || '']); };
  Object.assign(OPS, {
    cutout: (s, o) => { const l = some(s, o.ids).concat(s.over.filter(c => (o.ids || []).includes(c.id))).filter(c => M[c.src].kind != 'sticker' && M[c.src].kind != 'scene'); if (!l.length) return null; const bg = o.bg == 'none' ? 'clear' : /^#[0-9a-f]{6}$/i.test(o.bg || '') ? o.bg : M['g-' + o.bg] ? 'g-' + o.bg : o.bg == 'blur' ? 'blur' : undefined; l.forEach(c => { c.cut = o.off ? undefined : 1; if (bg) c.cb = bg; }); look().catch(() => { }); return [o.off ? 'Put the background back' : 'Remove the background' + many(l), o.off ? '' : 'Finds the people. No green screen needed']; },
    hidefaces: (s, o) => { const l = some(s, o.ids).filter(c => M[c.src].kind != 'sticker'); if (!l.length) return null; l.forEach(c => { c.hf = o.off ? undefined : ['blur', 'pixel', 'bar', 'ba'].includes(o.kind) ? o.kind : 'blur'; }); look().catch(() => { }); return [o.off ? 'Show faces again' : 'Hide faces' + many(l), o.off ? '' : 'Watch it through before you share it']; },
    steady: (s, o) => { const l = some(s, o.ids).filter(plainClip); if (!l.length) return null; l.forEach(c => todo(s, 'steady', c.id, STEADY[o.kind] ? o.kind : 'soft')); return ['Steady the shot' + many(l), 'Starts when you keep it, and takes a moment']; },
    inframe: (s, o) => { const l = some(s, o.ids).filter(plainClip); if (!l.length) return null; l.forEach(c => todo(s, 'inframe', c.id)); return ['Keep the person in frame' + many(l), 'Starts when you keep it, and takes a moment']; },
    autocaptions: (s, o) => { if (!talkers(s).length) return null; todo(s, 'captions', '', o.style == 'Caption' ? 'Caption' : ''); return ['Captions from what\'s said', 'Starts when you keep it, and takes a moment']; },
  });
  async function runTodo(l) { for (const [k, id, v] of l) { if (k == 'steady') await steady(id, v || 'soft'); if (k == 'inframe') await reframe(id).catch(() => { }); if (k == 'captions') await captions(v ? { look: v } : {}); if (api.tasks[k]) await api.tasks[k](id, v); } }
  const act0 = act; act = function (a) { const r = act0(a); if (a == 'keep' && !P && S.todo) { const l = S.todo; delete S.todo; save(); runTodo(l); } return r; };
  const ex0 = EXTRA; window.EXTRA = EXTRA = function () { return ex0() + `
Smart tools that look at the footage: {"do":"cutout","ids"?,"bg":"blur|none|#hex or a backdrop name","off"?} removes the background behind people without a green screen. {"do":"hidefaces","ids"?,"kind":"blur|pixel|bar|ba","off"?} covers every face. {"do":"steady","ids"?,"kind":"soft|strong|lock"} fixes shaky shots. {"do":"inframe","ids"?} keeps a person in view when the frame is tall. {"do":"autocaptions","style":"Pop|Caption"} writes captions from the speech. Use autocaptions when no script was given.`; };
  const xc0 = extraClause; window.extraClause = extraClause = function (q, l, I, w, when, off) {
    const real = cur().clips.some(c => ['video', 'image'].includes(M[c.src].kind));
    if (real && /\bfaces?\b/.test(l) && !/smooth|funny|closer|zoom/.test(l) && /blur|hide|censor|pixel|cover|black bar|anonym|show|put/.test(l)) return [{ do: 'hidefaces', kind: /pixel/.test(l) ? 'pixel' : /bar/.test(l) ? 'bar' : /\bba\b|slime/.test(l) ? 'ba' : 'blur', off: off || /\bshow\b/.test(l) || undefined, ...w }];
    if (/like a tripod|tripod shot|shak(y|iness|ing)|stab[ie]l|steady|smooth (out )?(the )?(camera|footage|shot|video)|wobbl/.test(l) && !/voice|add|effect|more shak/.test(l)) return [{ do: 'steady', kind: /tripod|still|lock/.test(l) ? 'lock' : /very|really|super/.test(l) ? 'strong' : 'soft', ...w }];
    if (/(remove|cut out|blur|replace|change|get rid of|delete|erase|swap).{0,24}back ?ground|portrait mode|background behind (me|him|her|them|us|the)\b/.test(l) && real && !/music|noise|sound|green/.test(l)) { const g = Object.keys(FX.grounds).find(k => k != 'green' && (l.includes(k) || l.includes(FX.grounds[k][0].toLowerCase()))) || (/space|galaxy/.test(l) ? 'stars' : ''); return [{ do: 'cutout', bg: g || (/white/.test(l) ? '#ffffff' : /black/.test(l) ? '#000000' : 'blur'), ...w }]; }
    if (/keep .{0,24}(in frame|centered|in the (middle|center|shot))|follow (the |my )?(person|face|speaker)|auto ?reframe/.test(l)) return [{ do: 'inframe', ...w }];
    if (/\b(captions?|subtitles?)\b/.test(l) && !off && !/["“:]|remove|delete|clear|bigger|smaller|color|colour|font|move|style|export|save|srt|\bsay/.test(q.toLowerCase()) && talkers(cur()).length) return [{ do: 'autocaptions', style: /simple|plain|bottom|small/.test(l) ? 'Caption' : undefined }];
    return xc0(q, l, I, w, when, off);
  };
  HELP.unshift([/caption|subtitle/, 'Open Text, then Captions, and press Make captions. Exo listens to your video and writes them, timed to every word. Your sound stays on this computer.'], [/back ?ground/, 'Click the clip, open Cutout and turn on Remove the background. It works on people, with no green screen, and you can put a blur, a color or a backdrop behind them.'], [/shak|stabil|steady/, 'Click the clip. Under Basic, find Camera fixes and choose how steady you want it. Exo zooms in a little to hide the moving edges.'], [/record|screen|webcam|camera/, 'Open Media and press Record. You can record your screen, your camera, both at once, or just your voice.'], [/follow|track|stick (to|it)/, 'Put a text, sticker or blur over the thing you want to follow. Then open Animate for text, or Motion for anything else, and press Follow.']);
  const pic = f => () => { const c = target(); if (!c) return toast('Add a clip first'); sel = c.id; render(); f(c); };
  window.moreCmds = [['Make captions from speech', 'auto subtitles automatic transcribe words talking', () => { goBin('caps'); captions(); }, 'text'], ['Remove the background', 'cutout person people background blur portrait', pic(() => { sideTab = 'cut'; each(c => { c.cut = 1; }); look().catch(x => toast(x.message)); render(); }), 'cut'], ['Hide every face', 'blur faces censor privacy anonymous people', pic(() => { sideTab = 'cut'; each(c => { c.hf = 'blur'; }); look().catch(x => toast(x.message)); render(); }), 'eye'], ['Steady a shaky shot', 'stabilize stabilise shake wobble smooth camera', pic(c => steady(c.id)), 'motion'], ['Keep the person in frame', 'reframe auto crop follow face vertical tall', pic(c => reframe(c.id).catch(() => { })), 'basic'], ['Follow something that moves', 'track tracking stick attach pin object', () => follow(sel), 'motion'], ['Record your screen', 'capture display gameplay tutorial', () => capture('screen'), 'shot'], ['Record your camera', 'webcam selfie facecam', () => capture('cam'), 'shot'], ['Record screen and camera', 'facecam tutorial reaction both', () => capture('both'), 'shot']];
  const api = { onheard: null, tasks: {}, todo, kit: { reader, small, rest }, wkey, said, unheard, talkers, LANG, size, captions, steady, reframe, follow, capture, recMenu, trail, script, job, look, faces, personIn: q => { if (!personMask(q)) return false; const d = mg.getImageData(0, 0, 256, 256).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 120) n++; return n > 400; }, words, opt, lines1, get ready() { return !!eyes; }, get busy() { return !!now; } };
  return api;
})();
window.Smart = Smart;
