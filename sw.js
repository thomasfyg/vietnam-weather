/* Service worker: keeps the app's own files on the phone so that it opens at once and works with no connection.

   TO PUBLISH A CHANGE: change any file, then change VERSION below. A phone fetches the whole new set in the
   background the next time the app is opened. Nothing is refreshed file by file, so a phone never runs a mix of old
   and new files.
   HOW AN UPDATE ARRIVES: the app opens at once from the files the phone has. A few seconds later the new set is in,
   this worker takes over, clears the old set and tells each open window of the app to load its own address again.
   So the new version shows by itself on that same opening, not on the one after. The page does nothing for this
   (the pages of v4 and before never listened for updates), and it happens once for each version: only when an older
   set was found and cleared, which is never true on a first install or a second time. The place that was open stays
   in the address, and the saved forecast and the stars are in the phone's storage, so nothing is lost.
   The converter lives on the same site in another folder: this worker only ever touches caches named "vnweather-...",
   only answers for files inside its own folder, and only reloads windows inside its own folder. The forecast itself
   is not kept here: the page keeps the last good one in the phone's storage, with the time it was fetched. */
const VERSION = "v5";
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
    await self.skipWaiting();                  // take over now; activate then reloads the open windows of an older version
  })());
});

/* After an update: every open window of this app loads its own address again, and so comes back as the new version.
   Not awaited by the caller: the page load this starts waits for activation to finish, so waiting for it inside
   activation would never end. Every failure is swallowed: a window that can't be reloaded just stays as it is until
   it is next opened. Windows outside this folder (the converter) are never touched.
   A window that shows a place has "#sapa" on its address, and going to the same address with the same "#" part is
   no reload at all, so there the version goes into the query string, which makes it a real page load. The page
   takes that mark off again. */
function reloadWindows() {
  try {
    const home = new URL("./", self.location.href);
    Promise.resolve(self.clients.matchAll({type: "window"})).then(list => {
      for (const client of list || []) {
        try {
          const url = new URL(client.url);
          if (url.origin !== home.origin || !url.pathname.startsWith(home.pathname) || typeof client.navigate !== "function") continue;
          if (url.hash) url.searchParams.set("v", VERSION);
          Promise.resolve(client.navigate(url.href)).catch(() => {});
        } catch (err) {}
      }
    }).catch(() => {});
  } catch (err) {}
}

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const old = names.filter(n => n.startsWith("vnweather-") && n !== CACHE);
    await Promise.all(old.map(n => caches.delete(n)));
    await self.clients.claim();
    if (old.length) reloadWindows();           // an update, not a first install; started, never waited for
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
