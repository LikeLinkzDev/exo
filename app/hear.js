// Listens to speech away from the main page, so the editor stays smooth. The sound never leaves the computer.
import { pipeline, env } from './lib/ai/speech.js';
// A busy download server gets a second and third chance.
const fetch0 = self.fetch; self.fetch = async (...a) => { let r; for (let i = 0; i < 4; i++) { r = await fetch0(...a); if (r.status !== 429 && r.status < 500) break; await new Promise(z => setTimeout(z, 1500 * 2 ** i)); } return r; };
env.allowLocalModels = false;
// Loads the engine straight from the app. The cached copy is a blob: script, which the app's security rules refuse.
env.useWasmCache = false;
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1)) : 1;
env.backends.onnx.wasm.wasmPaths = { mjs: new URL('lib/ai/ort-wasm.js', import.meta.url).href, wasm: new URL('lib/ai/ort.wasm', import.meta.url).href };
const made = {};
onmessage = async ({ data: { id, model, sound, lang, en } }) => {
  const say = m => postMessage({ id, ...m });
  try {
    const files = {};
    const ear = await (made[model] ||= pipeline('automatic-speech-recognition', model, { device: 'wasm', dtype: 'q8', progress_callback: p => { if (p.file && p.total) { files[p.file] = [p.loaded || 0, p.total]; const v = Object.values(files); say({ got: v.reduce((a, x) => a + x[0], 0), of: v.reduce((a, x) => a + x[1], 0) }); } } }).catch(e => { delete made[model]; throw e; }));
    say({ ready: 1 });
    const out = await ear(sound, { return_timestamps: 'word', ...(/\.en/.test(model) ? {} : { language: lang || undefined, task: en ? 'translate' : 'transcribe' }) });
    say({ done: 1, text: out.text, words: (out.chunks || []).map(c => [c.text, c.timestamp[0], c.timestamp[1]]) });
  } catch (e) { say({ bad: String(e && e.message || e) }); }
};
