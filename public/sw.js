/*
 * Service worker (PWA): passages you open are kept for offline reading.
 * - Pages under /passages/ and /library/ are saved when they load (network first, cache as fallback).
 * - Static build files (/_next/static/, /icons/) are cache-first: their names change with every build.
 * - Any other page that cannot load offline shows /offline.
 * Answers are never cached: grading always happens on the server (Server Actions are POST, not cached).
 * Uploaded passages (/passages/own-*, feature 30) are private and are NEVER saved, so their text does not stay
 * on a shared device. v2 also drops every page saved by v1.
 */
const VERSION = "v2";
const PAGES = `pages-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const OFFLINE_URL = "/offline";
const READABLE = /^\/(passages|library)\/(?!own-)[a-z0-9-]+$/;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // The offline page and the build files it needs, so it works (lists saved passages) without a network.
      const res = await fetch(OFFLINE_URL, { cache: "reload" });
      const html = await res.clone().text();
      await (await caches.open(PAGES)).put(OFFLINE_URL, res);
      const files = [...new Set([...html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)].map((m) => m[0]))];
      await (await caches.open(ASSETS)).addAll(["/icons/icon-192.png", ...files]).catch(() => {});
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== ASSETS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isAsset = (url) => url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) (await caches.open(ASSETS)).put(request, res.clone());
  return res;
}

async function pageNetworkFirst(request) {
  const url = new URL(request.url);
  try {
    const res = await fetch(request);
    if (res.ok && READABLE.test(url.pathname)) (await caches.open(PAGES)).put(url.pathname, res.clone());
    return res;
  } catch {
    return (await caches.match(url.pathname)) || (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (request.mode === "navigate") event.respondWith(pageNetworkFirst(request));
});

/** The page asks to keep itself and the files it already loaded (before the worker was in control). */
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "cache-page") return;
  event.waitUntil(
    (async () => {
      const assets = await caches.open(ASSETS);
      for (const u of data.assets || []) {
        try {
          const url = new URL(u, self.location.origin);
          if (url.origin === self.location.origin && isAsset(url) && !(await assets.match(url.href))) await assets.add(url.href);
        } catch {
          /* skip one file */
        }
      }
      const path = new URL(data.page, self.location.origin).pathname;
      if (READABLE.test(path) && !(await caches.match(path))) {
        const res = await fetch(path);
        if (res.ok) await (await caches.open(PAGES)).put(path, res);
      }
    })(),
  );
});
