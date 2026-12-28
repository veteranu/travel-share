// travel_share: keeps the viewer itself and answers with the saved map. The copies are kept by the page.
// Everything is limited to this folder: other sites of the same account share the address.
const VERSION = "6e2eaab73bf8";
const FILES = ["assets/DocBody-CPcVEdmI.js","assets/ExportPage-B4ozLJlw.js","assets/ScheduleDay-Dm9kJ0T8.js","assets/Viewer-BioiZEHV.js","assets/index-CQWlRPRW.js","assets/index-CX9F7rRo.css","assets/mapStyle-BOIkxmIW.js","assets/maplibre-gl-XCSuQNyM.js","assets/maplibre-gl-worker-BOrYnPHS.js","assets/tripCanvas-Bp8PX4d-.css","assets/tripCanvas-D52LXDPk.js","icons/apple-touch-icon.png","icons/icon-192.png","index.html"];
const APP = "travel-share-app-";
const MAP = "travel-share-map-";
const TILES = "https://tiles.openfreemap.org/";
const SLOW = 4000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(APP + VERSION)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "no-cache" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(APP) && k !== APP + VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** The net, unless it takes too long and there is something kept. */
async function netFirst(request, kept) {
  let timer;
  const net = fetch(request).then((answer) => (answer.ok ? answer : Promise.reject(new Error(String(answer.status)))));
  const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("slow")), SLOW)));
  try {
    return await Promise.race([net, late]);
  } catch {
    return (await kept()) ?? net.catch(() => fetch(request));
  } finally {
    clearTimeout(timer);
  }
}

async function savedMap(url) {
  for (const name of await caches.keys()) {
    if (!name.startsWith(MAP)) continue;
    const found = await (await caches.open(name)).match(url);
    if (found) return found;
  }
  return undefined;
}

async function map(request) {
  const url = request.url.replace(/\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)$/, "/planet/_/$1");
  // What names the current tiles is asked for anew; tiles, letters and signs that were saved are used at once.
  if (!/\.(pbf|png|json)$/.test(new URL(url).pathname)) return netFirst(request, () => savedMap(url));
  const found = await savedMap(url);
  if (found) return found;
  try {
    return await fetch(request);
  } catch (error) {
    // Without these letters the names that need them stay out; an error would leave out the whole tile.
    if (new URL(url).pathname.startsWith("/fonts/")) return new Response(new Uint8Array(0));
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.url.startsWith(TILES)) return event.respondWith(map(request));
  const scope = self.registration.scope;
  if (!request.url.startsWith(scope)) return;
  const name = request.url.slice(scope.length).split(/[?#]/)[0];
  if (name.startsWith("s/")) return; // a copy: the page looks after it
  const app = () => caches.open(APP + VERSION);
  if (request.mode === "navigate") {
    event.respondWith(netFirst(request, async () => (await app()).match("index.html")));
  } else if (FILES.includes(name)) {
    event.respondWith(app().then(async (cache) => (await cache.match(name)) ?? fetch(request)));
  }
});
