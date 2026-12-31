/* Service worker: keeps the app's own files on the phone so that it opens at once and works with no connection.

   TO PUBLISH A CHANGE: change any file, then change VERSION below. Phones fetch the whole new set in the background
   and use it the next time the app is opened. Nothing is refreshed file by file, so a phone never runs a mix of
   old and new files.
   The converter lives on the same site in another folder: this worker only ever touches caches named "vnweather-...",
   and only answers for files inside its own folder. The forecast itself is not kept here: the page keeps the last
   good one in the phone's storage, with the time it was fetched. */
const VERSION = "v4";
const CACHE = "vnweather-" + VERSION;
const PAGE = "./index.html";
/* every file the app needs; one missing file fails the install and the old version stays */
const SHELL = [
  "./index.html",
  "./app.css",
  "./app.js",
  "./manifest.webmanifest",
  "./fonts/barlow-condensed-latin-500-normal.woff2",
  "./fonts/barlow-condensed-latin-600-normal.woff2",
  "./fonts/barlow-condensed-latin-700-normal.woff2",
  "./fonts/barlow-condensed-vietnamese-500-normal.woff2",
  "./fonts/barlow-condensed-vietnamese-600-normal.woff2",
  "./fonts/barlow-condensed-vietnamese-700-normal.woff2",
  "./fonts/be-vietnam-pro-latin-400-normal.woff2",
  "./fonts/be-vietnam-pro-latin-500-normal.woff2",
  "./fonts/be-vietnam-pro-latin-600-normal.woff2",
  "./fonts/be-vietnam-pro-vietnamese-400-normal.woff2",
  "./fonts/be-vietnam-pro-vietnamese-500-normal.woff2",
  "./fonts/be-vietnam-pro-vietnamese-600-normal.woff2",
  "./icons/favicon.svg",
  "./icons/favicon-32.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png"
];

/* a copy that can answer a page load: a response that followed a redirect can't */
function plain(res) {
  return res.redirected ? res.blob().then(body => new Response(body, {status: res.status, statusText: res.statusText, headers: res.headers})) : Promise.resolve(res);
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      await Promise.all(SHELL.map(async path => {
        const res = await fetch(new Request(path, {cache: "reload"}));      // from the server, not the browser's own cache
        if (!res || !res.ok) throw new Error("could not fetch " + path);
        await cache.put(path, await plain(res));
      }));
    } catch (err) {
      await caches.delete(CACHE);              // all or nothing
      throw err;
    }
    await self.skipWaiting();                  // ready for the next opening; an open page keeps what it has loaded
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith("vnweather-") && n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;                   // the forecast and anything else from outside: not ours, never kept here
  const scope = new URL("./", self.location.href).pathname;
  if (!url.pathname.startsWith(scope)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    /* opening the app: ./, ./index.html and either with a query string all get the cached page */
    const hit = req.mode === "navigate"
      ? await cache.match(PAGE)
      : await cache.match(req, {ignoreSearch: true, ignoreVary: true});
    if (hit) return hit;
    try {
      return await fetch(req);
    } catch (err) {
      if (req.mode === "navigate") { const page = await cache.match(PAGE); if (page) return page; }
      return new Response("Offline", {status: 503, statusText: "Offline", headers: {"Content-Type": "text/plain; charset=utf-8"}});
    }
  })());
});
