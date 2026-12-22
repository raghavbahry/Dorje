import base64, hashlib, json, os, shutil
here = os.path.dirname(os.path.abspath(__file__)); os.chdir(here); out = '..' if os.path.basename(here) == 'src' else '../dorje-repo'
rd = lambda p: open(p, encoding='utf-8').read()
font = base64.b64encode(open('anek.woff2', 'rb').read()).decode()
dsp, lame, app = rd('dsp.js'), rd('lame.js'), rd('app.js')
for s in (dsp, lame, app): assert '</script' not in s.lower()
p = rd('page.html')
def R(a, b):
    global p
    assert p.count(a) == 1, a; p = p.replace(a, b)
R('/*FONT*/', '@font-face{font-family:"Anek Latin";src:url(data:font/woff2;base64,' + font + ') format("woff2");font-weight:100 800;font-stretch:75% 125%;font-display:block}')
R('/*DSP*/', dsp); R('/*LAME*/', lame)
assert app.count('/*PLACES*/') == 1
R('/*APP*/', app.replace('/*PLACES*/', rd('places.js')))
open(out + '/index.html', 'w', encoding='utf-8').write(p)
json.dump({'name': 'Dorje', 'short_name': 'Dorje', 'description': 'Singing bowls, waterfalls and thunder. Works offline.', 'start_url': './', 'scope': './', 'display': 'standalone', 'orientation': 'any', 'background_color': '#2a0b0f', 'theme_color': '#7d1a1f',
  'icons': [{'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png'}, {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png'}, {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'}]}, open(out + '/manifest.webmanifest', 'w'), indent=1)
files = ['index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']
ver = hashlib.sha1(b''.join(open(out + '/' + f, 'rb').read() for f in files if os.path.exists(out + '/' + f))).hexdigest()[:10]
open(out + '/sw.js', 'w').write("""// keeps every file of Dorje on the device so it opens and runs with no signal
const CACHE = 'dorje-%s';
const FILES = ['./', %s];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dorje-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => { const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return; e.respondWith(caches.open(CACHE).then(c => c.match(q, { ignoreSearch: true })).then(h => h || fetch(q))); });
// if another app on this address clears the store, fill it again the next time Dorje opens with signal
self.addEventListener('message', e => { if (e.data === 'check') e.waitUntil(caches.open(CACHE).then(c => c.keys().then(k => k.length < FILES.length ? c.addAll(FILES) : null)).catch(() => {})); });
""" % (ver, ', '.join(repr('./' + f) for f in files)))
open(out + '/.nojekyll', 'w').close()
if out != '..': os.makedirs(out + '/src', exist_ok=True)
for f in ['dsp.js', 'places.js', 'app.js', 'page.html', 'lame.js', 'anek.woff2', 'build.py']:
    if out != '..': shutil.copy(f, out + '/src/' + f)
print('built', ver, len(p) // 1024, 'KB')
