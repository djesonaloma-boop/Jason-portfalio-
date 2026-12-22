/* GENESIX — PWA : service worker, bouton d'installation, permission des notifications.
   Chargé par toutes les pages (<script src="pwa.js" defer>). */
(function () {
  "use strict";

  var SW_URL = "firebase-messaging-sw.js";
  var ASK_KEY = "genesix_notif_asked";       // dernière fois qu'on a demandé (ms)
  var ASK_DELAY = 3 * 24 * 3600 * 1000;      // on redemande après 3 jours si "Plus tard"

  /* ---------- 1. Service worker ---------- */
  var swReady = null;
  if ("serviceWorker" in navigator) {
    swReady = new Promise(function (resolve) {
      var go = function () {
        navigator.serviceWorker.register(SW_URL, { updateViaCache: "none" })
          .then(resolve).catch(function (e) { console.warn("Service worker :", e); resolve(null); });
      };
      if (document.readyState === "complete") go(); else addEventListener("load", go);
    });
  }

  /* ---------- 2. Installation (navigateur ; inutile dans l'app Android) ---------- */
  addEventListener("beforeinstallprompt", function (e) {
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
  addEventListener("appinstalled", function () {
    var b = document.getElementById("pwa-install"); if (b) b.remove();
  });

  /* ---------- 3. Notifications ---------- */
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
      '<div style="font-size:13px;opacity:.85;margin-bottom:12px">Reçois tes messages, appels et statuts même quand GENESIX est fermé.</div>' +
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
        else if (Notification.permission === "denied")
          toast("Notifications bloquées : autorise-les dans les réglages de l'application.");
      });
    };
  }

  function recentlyAsked() {
    try { return Date.now() - Number(localStorage.getItem(ASK_KEY) || 0) < ASK_DELAY; }
    catch (e) { return false; }
  }

  function onUser(user) {
    if (!user || !supported) return;
    if (Notification.permission === "granted") {
      enable();                                   // renouvelle le jeton en silence
    } else if (Notification.permission === "default" && !recentlyAsked()) {
      setTimeout(showBanner, 2500);
    }
  }

  function boot() {
    var f = fb();
    if (!f || !f.auth) return false;
    f.auth.onAuthStateChanged(onUser);
    // Message reçu pendant que l'app est ouverte mais en arrière-plan
    if (supported && f.onForegroundMessage) {
      f.onForegroundMessage(function (payload) {
        if (!document.hidden || Notification.permission !== "granted") return;
        var n = payload.notification || {}, d = payload.data || {};
        navigator.serviceWorker.ready.then(function (reg) {
          reg.showNotification(n.title || d.title || "GENESIX", {
            body: n.body || d.text || "",
            icon: "icon-192.png",
            data: { link: d.link || "discussions.html" }
          });
        });
      });
    }
    return true;
  }

  // firebase.js est un module : on attend qu'il ait exposé window.GenesixFirebase
  // (pages sans firebase.js, comme offline.html : rien à faire).
  if (supported) {
    var tries = 0;
    var timer = setInterval(function () {
      if (boot() || ++tries > 40) clearInterval(timer);
    }, 250);
  }

  /* API utilisable depuis une page : GenesixPWA.enableNotifications(), .testNotification() */
  window.GenesixPWA = {
    enableNotifications: enable,
    testNotification: function () {
      if (!supported || Notification.permission !== "granted") return Promise.resolve(false);
      return navigator.serviceWorker.ready.then(function (reg) {
        return reg.showNotification("GENESIX", {
          body: "Les notifications fonctionnent 🎉",
          icon: "icon-192.png",
          data: { link: "notifications.html" }
        }).then(function () { return true; });
      });
    }
  };
})();
