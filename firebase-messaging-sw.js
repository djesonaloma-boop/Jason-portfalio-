/* GENESIX — service worker unique (PWA + notifications push).
   Doit rester à la racine du site : /firebase-messaging-sw.js
   - Hors ligne : page offline.html
   - Cache léger des fichiers de GENESIX (jamais Firebase / Cloudinary / API)
   - Messages et appels reçus même application fermée
   Aucun script externe n'est chargé ici : son installation ne peut pas être
   bloquée par un réseau lent. Jamais de notification muette ni de son personnalisé. */
"use strict";

const CACHE = "genesix-v3";
const ACTIONS = "genesix-actions";               // action « Décrocher / Refuser » en attente
const SCOPE = self.registration.scope;
const url = (p) => new URL(p, SCOPE).href;
const PRECACHE = ["offline.html", "manifest.webmanifest", "icon-192.png", "icon-512.png"].map(url);

const VIBRATE_MESSAGE = [200, 100, 200];
const VIBRATE_CALL = [500, 300, 500, 300, 500];
const RING_EVERY_MS = 5000;                      // l'alerte d'appel est rejouée toutes les 5 s…
const RING_TIMES = 6;                            // …environ 30 secondes au total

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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== ACTIONS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* ------------------------------ Chargement / hors ligne ------------------------------ */
function fetchWithTimeout(req, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    fetch(req).then((r) => { clearTimeout(timer); resolve(r); }, (e) => { clearTimeout(timer); reject(e); });
  });
}

async function page(req) {
  try {
    return await fetchWithTimeout(req, 15000);   // jamais d'écran noir sans fin
  } catch (e) {
    return (await caches.match(url("offline.html"))) || Response.error();
  }
}

async function asset(event) {
  const req = event.request;
  const cache = await caches.open(CACHE);
  const net = fetch(req).then((res) => {
    if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
    return res;
  });
  const hit = await cache.match(req);
  /* Code : toujours la dernière version ; le cache ne sert que si le réseau échoue ou traîne. */
  if (/\.(?:js|css|webmanifest)$/i.test(new URL(req.url).pathname)) {
    if (!hit) return net;
    event.waitUntil(net.catch(() => {}));
    return Promise.race([net, new Promise((_, no) => setTimeout(no, 4000))]).catch(() => hit);
  }
  /* Images et polices : cache d'abord, mise à jour en arrière-plan. */
  if (hit) { event.waitUntil(net.catch(() => {})); return hit; }
  return net;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;                  // Firebase, Cloudinary, CDN
  if (u.pathname.startsWith("/api/") || u.pathname.startsWith("/.well-known/")) return;
  if (u.pathname.endsWith("firebase-messaging-sw.js") || u.searchParams.has("gxping")) return;

  if (req.mode === "navigate") { event.respondWith(page(req)); return; }
  if (/\.(?:js|css|png|jpg|jpeg|webp|svg|ico|woff2?|webmanifest)$/i.test(u.pathname)) {
    event.respondWith(asset(event));
  }
});

/* ------------------------------ Notifications push ------------------------------ */
const ended = new Set();                          // appels terminés, décrochés ou refusés
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const windows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

/* N'ouvre que des pages de GENESIX. */
function safeLink(link) {
  try {
    const u = new URL(link || "discussions.html", SCOPE);
    return u.href.startsWith(SCOPE) ? u.href : url("discussions.html");
  } catch (e) { return url("discussions.html"); }
}

function callOptions(d) {
  return {
    body: d.body || "Appel entrant",
    icon: d.icon || url("icon-192.png"),
    badge: url("icon-192.png"),
    tag: "gx-call-" + d.callId,
    renotify: true,
    requireInteraction: true,
    vibrate: VIBRATE_CALL,
    actions: [
      { action: "accept", title: "Décrocher" },
      { action: "decline", title: "Refuser" }
    ],
    data: { kind: "call", callId: d.callId, link: d.link, push: true }
  };
}

async function ringCall(d) {
  if (ended.has(d.callId)) return;
  const tag = "gx-call-" + d.callId;
  const title = d.title || "Appel GENESIX";
  await self.registration.showNotification(title, callOptions(d));
  for (let i = 1; i < RING_TIMES; i++) {
    await wait(RING_EVERY_MS);
    if (ended.has(d.callId)) return;
    const still = await self.registration.getNotifications({ tag });
    if (!still.length) return;                    // balayée ou touchée par l'utilisateur
    if ((await windows()).some((c) => c.visibilityState === "visible")) return;
    await self.registration.showNotification(title, callOptions(d));
  }
}

async function endCall(d) {
  ended.add(d.callId);
  return self.registration.showNotification(d.title || "GENESIX", {
    body: d.body || "Appel manqué",
    icon: url("icon-192.png"),
    badge: url("icon-192.png"),
    tag: "gx-call-" + d.callId,                   // remplace la notification d'appel
    data: { kind: "message", link: d.link || "appels.html" }
  });
}

async function showMessage(d) {
  const link = safeLink(d.link);
  const list = await windows();
  /* La discussion est déjà à l'écran : inutile de la signaler. */
  if (list.some((c) => c.visibilityState === "visible" && c.url === link)) return;
  return self.registration.showNotification(d.title || "GENESIX", {
    body: d.body || d.text || "Nouveau message",
    icon: d.icon || url("icon-192.png"),
    badge: url("icon-192.png"),
    tag: d.tag || "gx-msg",
    renotify: true,
    vibrate: VIBRATE_MESSAGE,
    data: { kind: "message", link: d.link }
  });
}

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (e) {}
  const d = Object.assign({}, payload.notification, payload.data);
  if (d.type === "call" && d.callId) event.waitUntil(ringCall(d));
  else if (d.type === "call_end" && d.callId) event.waitUntil(endCall(d));
  else event.waitUntil(showMessage(d));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const isCall = data.kind === "call";
  if (isCall) ended.add(data.callId);
  const target = safeLink(data.link);

  event.waitUntil((async () => {
    const action = isCall && (event.action === "accept" || event.action === "decline") ? event.action : "";
    if (action) {
      const cache = await caches.open(ACTIONS);
      await cache.put(url("__gx_call_action"), new Response(JSON.stringify({ callId: data.callId, action, at: Date.now() })));
    }
    const list = (await windows()).filter((c) => c.url.startsWith(SCOPE));
    const client = list.find((c) => c.focused) || list.find((c) => c.visibilityState === "visible") || list[0];
    if (client) {
      /* La page décide : elle ne se recharge pas si un appel est en cours. */
      client.postMessage(isCall ? { type: "gx-call-action" } : { type: "gx-open", url: target });
      try { return await client.focus(); } catch (e) {}
    }
    return self.clients.openWindow(target);
  })());
});
