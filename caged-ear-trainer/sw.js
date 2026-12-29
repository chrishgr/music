/* Makes the page work without a network once it has been opened, which is also what lets a phone install it.
   With a network the newest page and scripts are always fetched, so an update shows on the next load; the saved copy is only
   for when there is none. Recorded notes and fonts never change under the same name, so those come from the saved copy.
   verify_app.mjs checks that the lists hold every file. */
const CACHE = 'fretboard-keys-1';
const PAGE = [
  './', 'manifest.webmanifest', 'static/icons/icon-192.png', 'static/icons/icon-512.png', 'static/icons/icon-maskable-512.png', 'static/icons/apple-touch-icon.png',
  'static/exercises.js', 'static/fonts/atkinson-hyperlegible-400-latin-ext.woff2', 'static/fonts/atkinson-hyperlegible-400-latin.woff2', 'static/fonts/atkinson-hyperlegible-700-latin-ext.woff2',
  'static/fonts/atkinson-hyperlegible-700-latin.woff2', 'static/fonts/familjen-grotesk-latin-ext.woff2', 'static/fonts/familjen-grotesk-latin.woff2', 'static/fonts/fonts.css',
  'static/ear.js', 'static/harmony.js', 'static/hum.js', 'static/listening.js', 'static/local-api.js', 'static/main.js',
  'static/midi.js', 'static/pages/caged.js', 'static/pages/chords.js', 'static/pages/home.js', 'static/pages/hum.js',
  'static/pages/jam.js', 'static/pages/learn.js', 'static/pages/lessons.js', 'static/pages/metronome.js',
  'static/pages/piano.js', 'static/pages/practice.js', 'static/pages/profile.js', 'static/pages/progressions.js', 'static/pages/scales.js',
  'static/pages/songs.js', 'static/pages/triads.js', 'static/pages/tuner.js', 'static/piano.js', 'static/pictures.js',
  'static/style.css', 'static/theory.js', 'static/ui.js'
];
const SOUNDS = [
  'static/sounds/guitar/As2.mp3', 'static/sounds/guitar/As3.mp3', 'static/sounds/guitar/As4.mp3', 'static/sounds/guitar/Cs3.mp3',
  'static/sounds/guitar/Cs4.mp3', 'static/sounds/guitar/Cs5.mp3', 'static/sounds/guitar/E2.mp3', 'static/sounds/guitar/E3.mp3',
  'static/sounds/guitar/E4.mp3', 'static/sounds/guitar/G2.mp3', 'static/sounds/guitar/G3.mp3', 'static/sounds/guitar/G4.mp3',
  'static/sounds/piano/A2.mp3', 'static/sounds/piano/A3.mp3', 'static/sounds/piano/A4.mp3', 'static/sounds/piano/A5.mp3',
  'static/sounds/piano/C2.mp3', 'static/sounds/piano/C3.mp3', 'static/sounds/piano/C4.mp3', 'static/sounds/piano/C5.mp3',
  'static/sounds/piano/C6.mp3', 'static/sounds/piano/Ds2.mp3', 'static/sounds/piano/Ds3.mp3', 'static/sounds/piano/Ds4.mp3',
  'static/sounds/piano/Ds5.mp3', 'static/sounds/piano/Fs2.mp3', 'static/sounds/piano/Fs3.mp3', 'static/sounds/piano/Fs4.mp3',
  'static/sounds/piano/Fs5.mp3'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([...PAGE, ...SOUNDS].map(f => new Request(f, { cache: 'no-cache' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(n => n.startsWith('fretboard-keys-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), base = new URL('./', self.location).pathname;
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(base)) return;
  const file = url.pathname.slice(base.length) || './';
  if (file !== './' && file !== 'index.html' && file !== 'manifest.webmanifest' && !file.startsWith('static/')) return;   // the backend answers for itself
  e.respondWith(/\.(mp3|woff2)$/.test(file) ? saved(file).then(r => r || fetch(e.request)) : newest(e.request, file === 'index.html' ? './' : file));
});
const saved = file => caches.open(CACHE).then(c => c.match(file));
async function newest(request, file) {
  try {
    const r = await fetch(request.url, { cache: 'no-cache' });
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(file, copy)).catch(() => {}); return r; }
    return r.status >= 500 ? await saved(file) || r : r;
  } catch (err) {
    const r = await saved(file);
    if (r) return r;
    throw err;
  }
}
