/* GENESIX — service worker unique (PWA + notifications push Firebase)
   Doit rester à la racine du site : /firebase-messaging-sw.js
   - Hors ligne : page offline.html quand le réseau est coupé
   - Cache léger des fichiers statiques (jamais Firebase / Cloudinary / API)
   - Notifications : SON = sonnerie système du téléphone
     On ne met JAMAIS de son custom, JAMAIS silent:true
     Comme ça Android joue la sonnerie choisie dans Paramètres */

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
  if (u.origin !== location.origin) return; // Firebase, Cloudinary, CDN : jamais touchés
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
messaging.onBackgroundMessage((payload) => {
  const d = payload.data || {};
  const n = payload.notification || {};

  // --- 1. APPEL : on affiche NOUS-MÊME, même si Firebase a envoyé une notification ---
  // Sinon l'appel ne sonne pas comme un appel, il disparaît vite
  if (d.type === "call" || d.type === "incoming_call") {
    return self.registration.showNotification(d.title || n.title || "Appel GENESIX", {
      body: d.body || n.body || d.text || "Quelqu'un t'appelle...",
      icon: d.icon || url("icon-192.png"),
      badge: url("icon-192.png"),
      tag: "genesix-call-" + (d.callId || "1"),
      renotify: true,
      requireInteraction: true, // reste affiché tant que tu ne réponds pas
      vibrate: [500, 300, 500, 300, 500, 300, 500], // vibration comme un appel
      // PAS DE silent, PAS DE sound = sonnerie système du téléphone
      actions: [
        { action: "answer", title: "Décrocher" },
        { action: "decline", title: "Refuser" }
      ],
      data: {
        link: d.link || "calls.html",
        callId: d.callId || "",
        type: "call",
        caller: d.caller || d.from || ""
      }
    });
  }

  // --- 2. MESSAGE NORMAL ---
  // Si Firebase a déjà envoyé "notification", le navigateur l'affiche tout seul, on ne fait pas de doublon
  if (payload.notification) return;

  return self.registration.showNotification(d.title || "GENESIX", {
    body: d.text || d.body || "",
    icon: d.icon || url("icon-192.png"),
    badge: url("icon-192.png"),
    tag: d.tag || d.chatId || "genesix-msg",
    renotify: true,
    vibrate: [200, 100, 200], // petite vibration message
    // PAS DE silent, PAS DE sound = sonnerie système du téléphone
    data: { link: d.link || "discussions.html" }
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const fcm = data.FCM_MSG && data.FCM_MSG.data ? data.FCM_MSG.data : {};
  const action = event.action;

  // Si l'utilisateur a cliqué "Refuser" sur un appel
  if (data.type === "call" && action === "decline") {
    // On ne rouvre pas l'app, on ferme juste
    return;
  }

  // Si "Décrocher" ou clic normal -> ouvrir la bonne page
  let link = data.link || fcm.link || "discussions.html";
  if (data.type === "call" && data.callId) {
    link = "calls.html?callId=" + data.callId + "&answer=1";
  }

  const target = new URL(link, SCOPE).href;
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
