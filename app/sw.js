// Keeps Exo working without internet. Fresh files win when there is a connection.
const NAME = 'exo-2.9.0', FILES = ["./","club.js","manifest.webmanifest","icon-192.png","icon-512.png","exo.css","exo.js","more.js","export.js","studio.js","smart.js","words.js","speak.js","color.js","story.js","make.js","demo.js","reel.js","cuts.js","voice.js","hear.js","friends.js","start.js","account.js","cloud.js","account.json","ba.js","scenes.js","fx.js","lib/mp4-muxer.js","lib/webm-muxer.js","fonts/anton.woff2","fonts/bangers.woff2","fonts/bebas-neue.woff2","fonts/caveat.woff2","fonts/dm-serif-display.woff2","fonts/geist-mono.woff2","fonts/instrument-sans.woff2","fonts/lobster.woff2","fonts/oswald.woff2","fonts/pacifico.woff2","fonts/permanent-marker.woff2","fonts/playfair-display.woff2","fonts/poppins.woff2","fonts/press-start-2p.woff2","fonts/righteous.woff2"];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('exo-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok && r.status === 200) { const copy = r.clone(); caches.open(NAME).then(c => c.put(e.request, copy)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
