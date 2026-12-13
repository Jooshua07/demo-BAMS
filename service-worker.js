const cachePrefix = "bams-demo-";
const cacheName = cachePrefix + "v12";
const scope = self.registration.scope;
const appFiles = [
  "./",
  "index.html",
  "Bantu-Office-Home.html",
  "Bantu-Office-Inbox.html",
  "Bantu-Office-Documents.html",
  "Bantu-Office-Compliance.html",
  "Bantu-Office-Expenditure.html",
  "Bantu-Office-Projects.html",
  "Bantu-Office-Settings.html",
  "Bantu-Office-Reminders.html",
  "office-dates.js",
  "office-database.js",
  "office-shell.js",
  "office-shell.css",
  "office-reminders.js",
  "office-files.js",
  "office-expense-periods.js",
  "office-project-paperwork.js",
  "vendor/pdf-lib-1.17.1.min.js",
  "seed-files/Mulala_Site_Accommodation_Demo.svg",
  "office-forms.css",
  "office-home-blue.css",
  "office-home-blue.js",
  "office-forms.js",
  "office-seed.js",
  "office-pwa.js",
  "bantu-emblem.png",
  "manifest.webmanifest",
  "bams-icon-192.png",
  "bams-icon-512.png"
].map(path => new URL(path, scope).href);
const appUrls = new Set(appFiles);

self.addEventListener("install", event => {
  const requests = appFiles.map(url => new Request(url, { cache: "reload" }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;

  const url = new URL(request.url);
  url.search = "";
  if (!appUrls.has(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(request);
      if (response.ok && !response.redirected) {
        await cache.put(url.href, response.clone()).catch(() => {});
      }
      return response;
    } catch (error) {
      const saved = await cache.match(url.href);
      if (saved) return saved;
      throw error;
    }
  })());
});
