========== FICHIER 1 : pwa.js ==========
/* GENESIX — PWA : service worker + install + notifications */
(function () {
  "use strict";
  var SW_URL = "./firebase-messaging-sw.js";
  var ASK_KEY = "genesix_notif_asked";
  var ASK_DELAY = 3 * 24 * 3600 * 1000;

  if ("serviceWorker" in navigator) {
    var go = function () {
      navigator.serviceWorker.register(SW_URL, { scope: "./", updateViaCache: "none" })
        .then(function () { console.log("GENESIX SW OK"); })
        .catch(function (e) { console.warn("Service worker :", e); });
    };
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go);
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    var old = document.getElementById("pwa-install"); if (old) old.remove();
    var b = document.createElement("button");
    b.id = "pwa-install";
    b.textContent = "Installer GENESIX";
    b.style.cssText = "position:fixed;top:calc(10px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:99999;padding:10px 18px;border:0;border-radius:99px;background:#7c5cff;color:#fff;font-weight:700";
    b.onclick = function () { b.remove(); e.prompt(); };
    document.body.appendChild(b);
    setTimeout(function () { b.remove(); }, 12000);
  });
  window.addEventListener("appinstalled", function () {
    var b = document.getElementById("pwa-install"); if (b) b.remove();
  });

  var supported = "Notification" in window && "serviceWorker" in navigator;
  function fb() { return window.GenesixFirebase || null; }
  function enable() {
    var f = fb();
    if (!f || !f.registerPushToken) return Promise.resolve(null);
    return f.registerPushToken();
  }
  function toast(msg) {
    var t = document.createElement("div");
    t.textContent = msg;
    t.style.cssText = "position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:100000;max-width:90vw;padding:12px 18px;border-radius:14px;background:#0b1535;color:#eef1fb;border:1px solid #2b4cff;font:600 14px sans-serif;text-align:center";
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3500);
  }
  function showBanner() {
    if (document.getElementById("gx-notif-banner")) return;
    var box = document.createElement("div");
    box.id = "gx-notif-banner";
    box.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:99998;padding:14px;border-radius:18px;background:#0b1535;color:#eef1fb;border:1px solid #2b4cff;box-shadow:0 8px 30px rgba(0,0,0,.5);font-family:sans-serif";
    box.innerHTML =
      '<div style="font-weight:700;margin-bottom:4px">Activer les notifications ?</div>' +
      '<div style="font-size:13px;opacity:.85;margin-bottom:12px">Reçois tes messages et appels même quand GENESIX est fermé, avec la sonnerie de ton téléphone.</div>' +
      '<div style="display:flex;gap:10px;justify-content:flex-end">' +
      '<button id="gx-notif-later" style="padding:9px 14px;border:0;border-radius:99px;background:transparent;color:#9fb0e6;font-weight:600">Plus tard</button>' +
      '<button id="gx-notif-yes" style="padding:9px 18px;border:0;border-radius:99px;background:#2b6bff;color:#fff;font-weight:700">Activer</button>' +
      "</div>";
    document.body.appendChild(box);
    box.querySelector("#gx-notif-later").onclick = function () {
      try { localStorage.setItem(ASK_KEY, String(Date.now())); } catch (e) {}
      box.remove();
    };
    box.querySelector("#gx-notif-yes").onclick = function () {
      box.remove();
      try { localStorage.setItem(ASK_KEY, String(Date.now())); } catch (e) {}
      enable().then(function (token) {
        if (token) toast("Notifications activées ✅");
        else if (Notification.permission === "denied") toast("Notifications bloquées : autorise-les dans les réglages de l'application.");
      });
    };
  }
  function recentlyAsked() {
    try { return Date.now() - Number(localStorage.getItem(ASK_KEY) || 0) < ASK_DELAY; }
    catch (e) { return false; }
  }
  function onUser(user) {
    if (!user || !supported) return;
    if (Notification.permission === "granted") { enable(); }
    else if (Notification.permission === "default" && !recentlyAsked()) { setTimeout(showBanner, 2500); }
  }
  function boot() {
    var f = fb();
    if (!f || !f.auth) return false;
    f.auth.onAuthStateChanged(onUser);
    if (supported && f.onForegroundMessage) {
      f.onForegroundMessage(function (payload) {
        if (!document.hidden || Notification.permission !== "granted") return;
        var n = payload.notification || {}, d = payload.data || {};
        navigator.serviceWorker.ready.then(function (reg) {
          reg.showNotification(n.title || d.title || "GENESIX", {
            body: n.body || d.text || "",
            icon: "icon-192.png",
            badge: "icon-192.png",
            tag: d.chatId || "genesix-msg",
            renotify: true,
            requireInteraction: false,
            vibrate: [200, 100, 200],
            data: { link: d.link || "discussions.html" }
          });
        });
      });
    }
    return true;
  }
  if (supported) {
    var tries = 0;
    var timer = setInterval(function () {
      if (boot() || ++tries > 40) clearInterval(timer);
    }, 250);
  }
  window.GenesixPWA = {
    enableNotifications: enable,
    testNotification: function () {
      if (!supported || Notification.permission !== "granted") return Promise.resolve(false);
      return navigator.serviceWorker.ready.then(function (reg) {
        return reg.showNotification("GENESIX", {
          body: "Les notifications fonctionnent 🎉",
          icon: "icon-192.png",
          badge: "icon-192.png",
          vibrate: [200, 100, 200],
          data: { link: "notifications.html" }
        }).then(function () { return true; });
      });
    }
  };
})();

========== FICHIER 2 : firebase-messaging-sw.js ==========
/* GENESIX — service worker unique (PWA + notifications push Firebase)
   Doit rester à la racine : /firebase-messaging-sw.js
   SON = sonnerie système du téléphone, JAMAIS de son custom, JAMAIS silent:true */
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
  if (u.origin !== location.origin) return;
  if (u.pathname.endsWith("firebase-messaging-sw.js")) return;
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() => caches.match(url("offline.html")).then((r) => r || Response.error()))
    );
    return;
  }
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

messaging.onBackgroundMessage((payload) => {
  const d = payload.data || {};
  const n = payload.notification || {};
  if (d.type === "call" || d.type === "incoming_call") {
    return self.registration.showNotification(d.title || n.title || "Appel GENESIX", {
      body: d.body || n.body || d.text || "Quelqu'un t'appelle...",
      icon: d.icon || url("icon-192.png"),
      badge: url("icon-192.png"),
      tag: "genesix-call-" + (d.callId || "1"),
      renotify: true,
      requireInteraction: true,
      vibrate: [500, 300, 500, 300, 500, 300, 500],
      actions: [
        { action: "answer", title: "Décrocher" },
        { action: "decline", title: "Refuser" }
      ],
      data: { link: d.link || "calls.html", callId: d.callId || "", type: "call", caller: d.caller || d.from || "" }
    });
  }
  if (payload.notification) return;
  return self.registration.showNotification(d.title || "GENESIX", {
    body: d.text || d.body || "",
    icon: d.icon || url("icon-192.png"),
    badge: url("icon-192.png"),
    tag: d.tag || d.chatId || "genesix-msg",
    renotify: true,
    vibrate: [200, 100, 200],
    data: { link: d.link || "discussions.html" }
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const fcm = data.FCM_MSG && data.FCM_MSG.data ? data.FCM_MSG.data : {};
  const action = event.action;
  if (data.type === "call" && action === "decline") return;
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

========== FICHIER 3 : offline.html ==========
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hors ligne - GENESIX</title>
<meta name="theme-color" content="#050a1a">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<script src="pwa.js" defer></script>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-content:center;text-align:center;background:#050a1a;color:#eef1fb;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:24px}
  .logo{width:92px;height:92px;margin:0 auto 16px;border-radius:26px;background:#7c5cff;display:grid;place-content:center;font-size:44px;font-weight:900;box-shadow:0 10px 30px rgba(124,92,255,.45)}
  h1{margin:8px 0 6px;font-size:24px}
  p{margin:0 auto 20px;max-width:320px;opacity:.75;font-size:14px;line-height:1.5}
  .status{display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:99px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);font-size:13px;font-weight:600;margin-bottom:18px}
  .dot{width:9px;height:9px;border-radius:50%;background:#ff4757;animation:blink 1.2s infinite}
  @keyframes blink{50%{opacity:.3}}
  button{padding:13px 26px;border:0;border-radius:99px;background:#7c5cff;color:#fff;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 6px 20px rgba(124,92,255,.4)}
  button:active{transform:scale(.97)}
  .tip{margin-top:18px;font-size:12px;opacity:.5}
</style>
</head>
<body>
  <div>
    <div class="logo">G</div>
    <h1>Pas de connexion</h1>
    <p>Vérifie ton Wi-Fi ou tes données mobiles. GENESIX va se reconnecter tout seul dès que internet revient.</p>
    <div class="status"><span class="dot"></span> <span id="status-text">Hors ligne</span></div>
    <br>
    <button onclick="location.reload()">Réessayer</button>
    <div class="tip">Tes messages seront envoyés dès que tu es de nouveau en ligne.</div>
  </div>
<script>
  window.addEventListener("online", function() {
    document.getElementById("status-text").textContent = "Connexion retrouvée...";
    setTimeout(function(){ location.href = "./index.html"; }, 800);
  });
  setInterval(function(){
    if (navigator.onLine) location.href = "./index.html";
  }, 3000);
</script>
</body>
</html>

========== FIN DU BLOC ==========
