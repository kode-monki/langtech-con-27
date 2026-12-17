const CACHE = "ltc27-v12";
const CORE = ["./","index.html","schedule.html","register.html","account.html","directory.html","admin-schedule.html","js/directory.js","js/account.js","js/auth.js","js/countries.js","travel.html","privacy.html","terms.html","css/style.css","js/config.js","js/app.js","js/schedule.js","js/register.js","data/schedule.json","manifest.webmanifest","icons/icon.svg"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE))));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { const c = r.clone(); caches.open(CACHE).then(ch => ch.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
