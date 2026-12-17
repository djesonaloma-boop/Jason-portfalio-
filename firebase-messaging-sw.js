/* GENESIX — service worker Firebase Cloud Messaging (notifications push, application fermée).
   Doit rester à la racine du site : /firebase-messaging-sw.js */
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

messaging.onBackgroundMessage(payload => {
  const n = payload.notification || {};
  const d = payload.data || {};
  self.registration.showNotification(n.title || d.title || "GENESIX", {
    body: n.body || d.text || "",
    icon: n.icon || "icon-192.png",
    data: { link: d.link || "discussions.html" }
  });
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || "discussions.html";
  event.waitUntil(clients.openWindow(link));
});

/* ===== PWA : cache hors ligne (réseau d'abord) ===== */
const CACHE = "genesix-v1";
const FICHIERS = [
  "./",
  "offline.html",
  "manifest.webmanifest",
  "pwa.js",
  "icon-192.png",
  "icon-512.png",
  "icons.js",
  "a-propos-de-genesix.html",
  "aide.html",
  "appareils-connectes.html",
  "appels.html",
  "assets/js/calls.js",
  "assets/js/firebase.js",
  "assets/js/icons.js",
  "assistant.html",
  "bloques.html",
  "boostage-statut.html",
  "confidentialite.html",
  "contacts.html",
  "conversation.html",
  "discussions.html",
  "forgot-password.html",
  "index.html",
  "login.html",
  "notifications.html",
  "nouvelle-discussion.html",
  "parametres-profil.html",
  "parametres.html",
  "profil.html",
  "qui-peut-voir-mes-statuts.html",
  "reaction-jaime.html",
  "register.html",
  "securite-comptes.html",
  "signiale.html",
  "statut.html",
  "stockage.html"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(FICHIERS.map(f => c.add(f))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(n => n.startsWith("genesix-") && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req).then(res => {
    if (res.status === 200) { const copie = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copie))); }
    return res;
  }).catch(async () =>
    (await caches.match(req, { ignoreSearch: true })) ||
    (req.mode === "navigate" ? caches.match("offline.html") : Response.error())));
});
