/* GENESIX — service worker unique (PWA + notifications push Firebase Cloud Messaging).
   Doit rester à la racine du site : /firebase-messaging-sw.js
   - Hors ligne : page offline.html quand le réseau est coupé
   - Cache léger des fichiers statiques de GENESIX (jamais Firebase / Cloudinary / API)
   - Notifications push application fermée */
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyARfWqt9-e7n9rA0ga7oFe4ovVBQMfSqrQ",
  authDomain: "davbot-v2.firebaseapp.com",
  projectId: "davbot-v2",
  messagingSenderId: "985135112738",
  appId: "1:985135112738:web:fb66e5f5d7f9f912d7607b"
});

const messaging = firebase.messaging();

/* ------------------------------ PWA / hors ligne ------------------------------ */
const CACHE = "genesix-v2";
const SCOPE = self.registration.scope;
const url = (p) => new URL(p, SCOPE).href;
const PRECACHE = ["offline.html", "manifest.webmanifest", "icon-192.png", "icon-512.png"].map(url);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin !== location.origin) return;           // Firebase, Cloudinary, CDN : jamais touchés
  if (u.pathname.endsWith("firebase-messaging-sw.js")) return;

  // Pages : réseau d'abord, page hors ligne si échec
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() => caches.match(url("offline.html")).then((r) => r || Response.error()))
    );
    return;
  }

  // Fichiers statiques (js, css, images, polices) : cache puis mise à jour en arrière-plan
  if (/\.(?:js|css|png|jpg|jpeg|webp|svg|ico|woff2?|webmanifest)$/i.test(u.pathname)) {
    event.respondWith(
      caches.open(CACHE).then((cache) =>
        cache.match(req).then((hit) => {
          const net = fetch(req).then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          }).catch(() => hit);
          return hit || net;
        })
      )
    );
  }
});

/* ------------------------------ Notifications push ------------------------------ */
/* Message "notification" : le navigateur l'affiche déjà tout seul (pas de doublon).
   Message "data" seul : on l'affiche ici. */
messaging.onBackgroundMessage((payload) => {
  if (payload.notification) return;
  const d = payload.data || {};
  return self.registration.showNotification(d.title || "GENESIX", {
    body: d.text || d.body || "",
    icon: d.icon || url("icon-192.png"),
    badge: url("icon-192.png"),
    tag: d.tag || undefined,
    data: { link: d.link || "discussions.html" }
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const fcm = data.FCM_MSG && data.FCM_MSG.data ? data.FCM_MSG.data : {};
  const target = new URL(data.link || fcm.link || "discussions.html", SCOPE).href;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(SCOPE) && "focus" in c) {
          if ("navigate" in c) c.navigate(target).catch(() => {});
          return c.focus();
        }
      }
      return clients.openWindow(target);
    })
  );
});
