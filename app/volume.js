/* Listening: how loud Exo plays, which speaker it uses, and a way to see that sound is really leaving the app. None of this changes the exported video. */
const Listen = (() => {
  const VOLUME = 'exo-listen'; let box = { v: 100, mute: false, to: '', ...mem(VOLUME, {}) }, out = null, eye = null, drawing = 0;
  box.v = clamp(+box.v || 0, 0, 100);
  const ICONS = { on: 'M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11', off: 'M4 9.500h3.500L12 5.500v13l-4.500-4H4zM16 9.500l5 5M21 9.500l-5 5' };
  I.spk = ICONS.on; I.spkoff = ICONS.off;
  const quiet = () => box.mute || !box.v, real = () => quiet() ? 0 : (box.v / 100) ** 1.6;
  const face = () => { const b = $('b-vol'); if (!b) return; b.innerHTML = ic(quiet() ? 'spkoff' : 'spk'); b.title = quiet() ? 'Sound is off in Exo' : `Volume ${box.v}%`; b.setAttribute('aria-label', quiet() ? 'Volume, sound is off' : `Volume, ${box.v}%`); };
  const set = o => { Object.assign(box, o); keep(VOLUME, box); if (out) out.gain.setTargetAtTime(real(), ac.currentTime, .015); face(); };

  const on0 = ctxOn; ctxOn = function () { const first = !ac; on0(); if (!first) return; out = ac.createGain(); out.gain.value = real(); eye = ac.createAnalyser(); eye.fftSize = 1024; master.disconnect(); master.connect(out); out.connect(ac.destination); out.connect(eye); window.speaker = out; if (box.to) use(box.to).catch(() => use('')); ac.onstatechange = () => { if (playing && ac.state != 'running' && ac.state != 'closed') ac.resume().catch(() => { }); }; };
  async function use(id) { if (ac && ac.setSinkId) await ac.setSinkId(id); set({ to: id }); }
  /* let go of the speaker and take it again, for when a headset comes or goes */
  async function again() { if (!ac || !ac.setSinkId) return ac && ac.resume(); const l = await outs(); if (box.to && !l.some(d => d.deviceId == box.to)) set({ to: '' }); try { await ac.setSinkId({ type: 'none' }); await ac.setSinkId(box.to); } catch (e) { await ac.setSinkId('').catch(() => { }); } await ac.resume(); if (playing) resync(); }
  const outs = async () => { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind == 'audiooutput' && d.label && d.deviceId != 'default' && d.deviceId != 'communications'); } catch (e) { return []; } };
  if (navigator.mediaDevices) navigator.mediaDevices.addEventListener?.('devicechange', () => { clearTimeout(again.t); again.t = setTimeout(async () => { await again().catch(() => { }); const d = $('sheet'); if (d && d.open && d.querySelector('#ls-v')) open1(); }, 500); });
  /* the sound clock has to move while playing. If it doesn't, the speaker is stuck. */
  const play0 = play; play = function (on) { play0(on); if (!on || !ac) return; const t = ac.currentTime; setTimeout(() => { if (playing && ac.currentTime - t < .05) again().catch(() => { }); }, 900); };

  const level = () => { if (!eye) return 0; const d = new Float32Array(1024); eye.getFloatTimeDomainData(d); let m = 0; for (const x of d) m = Math.max(m, Math.abs(x)); return m; };
  async function test() { ctxOn(); await ac.resume(); const t = ac.currentTime + .05;[523.25, 659.25, 783.99].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + i * .22); g.gain.linearRampToValueAtTime(.35, t + i * .22 + .02); g.gain.exponentialRampToValueAtTime(.001, t + i * .22 + .5); o.connect(g).connect(out); o.start(t + i * .22); o.stop(t + i * .22 + .55); }); }
  /* why the project itself may be silent */
  function why() { const s = cur(), l = [...s.clips, ...s.over, ...s.audio].filter(c => M[c.src] && M[c.src].data); if (!l.length) return 'Nothing in this video has sound yet. Add music from Sounds, or a clip with sound.'; if (l.every(c => c.mt || !c.vol || s.tk && Object.values(s.tk).some(k => k.m) && !spokenTrack(s, c))) return 'Every clip with sound is muted or turned down in this video.'; return ''; }
  const spokenTrack = (s, c) => { const k = s.audio.includes(c) ? 'a' : s.over.includes(c) ? 'o' : 'v'; return !(s.tk && s.tk[k] && s.tk[k].m); };
  async function open1() {
    const l = ac && !ac.setSinkId ? [] : await outs(), w = why(), d = sheet('Volume', `<label class="lsrow"><span>Volume</span><input type="range" id="ls-v" min="0" max="100" value="${box.mute ? 0 : box.v}"><output id="ls-o">${box.mute ? 0 : box.v}%</output></label>
<div class="lsrow"><span>Level</span><div id="ls-m" role="img" aria-label="Sound level"><i></i></div><button class="btn" id="ls-t">Play a test sound</button></div>
${l.length ? `<label class="lsrow"><span>Speaker</span><select id="ls-s"><option value="">Same as the computer</option>${l.map(x => `<option value="${esc(x.deviceId)}"${x.deviceId == box.to ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>` : ''}
${w ? `<p class="lsnote">${w}</p>` : ''}<p class="sm">If the bar moves but you hear nothing, the sound is going to another speaker or Exo is turned down in your computer's volume mixer.${l.length ? ' Pick your speaker above.' : ''} This only changes what you hear, not the video you export.</p>`);
    const v = d.querySelector('#ls-v'); v.oninput = () => { set({ v: +v.value, mute: false }); d.querySelector('#ls-o').textContent = v.value + '%'; }; d.querySelector('#ls-t').onclick = () => { if (quiet()) { set({ v: 80, mute: false }); v.value = 80; d.querySelector('#ls-o').textContent = '80%'; } test(); };
    const s = d.querySelector('#ls-s'); if (s) s.onchange = async () => { const was = box.to; try { ctxOn(); await use(s.value); test(); } catch (e) { s.value = was; toast('Exo can\'t use that speaker'); } };
    cancelAnimationFrame(drawing); const bar = d.querySelector('#ls-m i'); let held = 0; const tick = () => { if (!d.open || !bar.isConnected) return; held = Math.max(level(), held * .9); bar.style.transform = `scaleX(${Math.min(1, held ** .6).toFixed(3)})`; drawing = requestAnimationFrame(tick); }; tick();
  }
  const b = document.createElement('button'); b.className = 'ic'; b.id = 'b-vol'; b.onclick = open1; $('b-guide').before(b); face();
  const mute = () => { set({ mute: !quiet(), ...(quiet() && !box.v ? { v: 80 } : {}) }); toast(quiet() ? 'Sound is off in Exo' : 'Sound is on'); };
  window.moreCmds.push(['Volume and speaker', 'sound no sound cant hear silent loud quiet headphones output device mixer', open1, 'spk'], ['Turn sound in Exo off or on', 'mute unmute silence', mute, 'spkoff']);
  HELP.unshift([/(can.?t|cannot|don.?t|not) hear|no (sound|audio)|(sound|audio).*(not work|isn.?t work|missing|broken|gone)|which speaker|wrong speaker/, 'Click the speaker under the picture. Play a test sound and watch the bar. If the bar moves, Exo is playing and the sound is going somewhere else, so pick your speaker there or check your computer\'s volume mixer.']);
  return { open: open1, set, level, test, again, why, get box() { return { ...box }; } };
})();
window.Listen = Listen;
