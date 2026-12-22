/* GENESIX — PWA : service worker, bouton d'installation, autorisations (micro, caméra, notifications).
   Chargé par toutes les pages (<script src="pwa.js" defer>). */
(function () {
  "use strict";

  var SW_URL = "./firebase-messaging-sw.js";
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

  /* ---------- barre Hors ligne / En ligne ---------- */
  function netBar(online) {
    var b = document.getElementById("gx-net");
    if (!b) {
      if (online) return;
      b = document.createElement("div");
      b.id = "gx-net";
      b.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:100001;padding:calc(5px + env(safe-area-inset-top)) 10px 5px;text-align:center;font:600 12px sans-serif;color:#fff";
      document.body.appendChild(b);
    }
    clearTimeout(netBar.t);
    b.hidden = false;
    b.style.background = online ? "#16a34a" : "#b4442e";
    b.textContent = online ? "En ligne" : "Hors ligne - messages envoyés quand internet revient";
    /* La page descend sous la barre : l'en-tête reste visible. */
    document.body.style.paddingTop = b.offsetHeight + "px";
    if (online) netBar.t = setTimeout(function () { b.hidden = true; document.body.style.paddingTop = ""; }, 2500);
  }
  addEventListener("online", function () { netBar(true); });
  addEventListener("offline", function () { netBar(false); });
  addEventListener("DOMContentLoaded", function () { if (!navigator.onLine) netBar(false); });
  addEventListener("gx-net", function (e) { netBar(e.detail); });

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

  /* ---------- 4. Autorisations (micro, caméra, notifications) ---------- */
  function mediaMessage(e, what) {
    var name = e && e.name;
    if (name === "NotAllowedError" || name === "SecurityError")
      return "Autorisation refusée : active " + what + " dans les réglages du téléphone (GENESIX ou Chrome), puis réessaie.";
    if (name === "NotFoundError") return "Aucun micro ou caméra trouvé sur cet appareil.";
    if (name === "NotReadableError") return "Le micro ou la caméra est déjà utilisé par une autre application.";
    return "Impossible d'accéder à " + what + ".";
  }

  /* Demande l'accès puis le relâche aussitôt. Retourne true si accordé. */
  function askMedia(constraints, what) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Les appels ne sont pas pris en charge sur cet appareil.");
      return Promise.resolve(false);
    }
    return navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      return true;
    }, function (e) {
      alert(mediaMessage(e, what));
      return false;
    });
  }

  window.GenesixAskMic = function () {
    return askMedia({ audio: true }, "le micro");
  };
  window.GenesixAskCallPermissions = function () {
    return askMedia({ audio: true, video: true }, "le micro et la caméra");
  };
  window.GenesixAskNotifications = function () {
    if (!supported) { alert("Les notifications ne sont pas prises en charge sur cet appareil."); return Promise.resolve(false); }
    return Promise.resolve(Notification.permission === "default" ? Notification.requestPermission() : Notification.permission)
      .then(function (permission) {
        if (permission !== "granted") {
          alert("Notifications bloquées : autorise-les dans les réglages de GENESIX.");
          return false;
        }
        return enable().then(function () { return true; });
      });
  };

  /* ---------- 5. Clic sur une notification alors que GENESIX est déjà ouvert ---------- */
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", function (e) {
      var m = e.data || {};
      if (m.type !== "gx-open" || !m.url || m.url === location.href) return;
      if (window.GenesixCalls && window.GenesixCalls.busy()) return;   // ne pas couper un appel
      if (new URL(m.url, location.href).origin === location.origin) location.href = m.url;
    });
    navigator.serviceWorker.startMessages();
  }

  /* API utilisable depuis une page : GenesixPWA.enableNotifications(), .testNotification() */
  window.GenesixPWA = {
    enableNotifications: enable,
    testNotification: function () {
      if (!supported || Notification.permission !== "granted") return Promise.resolve(false);
      return navigator.serviceWorker.ready.then(function (reg) {
        return reg.showNotification("GENESIX", {
          body: "Les notifications fonctionnent 🎉",
          vibrate: [200, 100, 200],
          icon: "icon-192.png",
          data: { link: "notifications.html" }
        }).then(function () { return true; });
      });
    }
  };
})();
