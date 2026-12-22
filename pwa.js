/* GENESIX — PWA : service worker + install + notifications + autorisations
   Son = sonnerie système du téléphone, même app fermée
   Autorisations : Notifications + Microphone + Caméra comme WhatsApp */
(function () {
  "use strict";

  var SW_URL = "./firebase-messaging-sw.js";
  var ASK_KEY = "genesix_notif_asked";
  var ASK_DELAY = 3 * 24 * 3600 * 1000;

  /* ---------- 1. Service worker ---------- */
  if ("serviceWorker" in navigator) {
    var go = function () {
      navigator.serviceWorker.register(SW_URL, { scope: "./", updateViaCache: "none" })
        .then(function () { console.log("GENESIX SW OK"); })
        .catch(function (e) { console.warn("Service worker :", e); });
    };
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go);
  }

  /* ---------- 2. Bouton Installer ---------- */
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
      enable();
    } else if (Notification.permission === "default" && !recentlyAsked()) {
      setTimeout(showBanner, 2500);
    }
  }

  function boot() {
    var f = fb();
    if (!f || !f.auth) return false;
    f.auth.onAuthStateChanged(onUser);
    if (supported && f.onForegroundMessage) {
      f.onForegroundMessage(function (payload) {
        if (!document.hidden || Notification.permission !== "granted") return;
        var n = payload.notification || {}, d = payload.data || {};
        var isCall = d.type === "call" || d.type === "incoming_call";
        navigator.serviceWorker.ready.then(function (reg) {
          if (isCall) {
            return reg.showNotification(d.title || n.title || "Appel GENESIX", {
              body: d.body || n.body || "Quelqu'un t'appelle...",
              icon: "icon-192.png",
              badge: "icon-192.png",
              tag: "genesix-call-" + (d.callId || "1"),
              renotify: true,
              requireInteraction: true,
              vibrate: [500, 300, 500, 300, 500],
              // PAS de silent, PAS de son custom = sonnerie système du téléphone
              actions: [
                { action: "answer", title: "Décrocher" },
                { action: "decline", title: "Refuser" }
              ],
              data: { link: d.link || "calls.html", callId: d.callId || "", type: "call" }
            });
          }
          return reg.showNotification(n.title || d.title || "GENESIX", {
            body: n.body || d.text || "",
            icon: "icon-192.png",
            badge: "icon-192.png",
            tag: d.chatId || "genesix-msg",
            renotify: true,
            requireInteraction: false,
            vibrate: [200, 100, 200],
            // PAS de silent, PAS de son custom = sonnerie système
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

  /* ---------- 4. AUTORISATIONS COMME WHATSAPP : Micro + Caméra + Notifications ---------- */
  // Android ne montre Micro / Caméra dans Paramètres que si on les a demandés au moins 1 fois.
  // On crée les fonctions ici, et on les appelle quand l'utilisateur clique sur Appeler.

  function stopStream(stream) {
    try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
  }

  // Demande MICRO seul - pour appel vocal
  function askMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve(false);
    return navigator.mediaDevices.getUserMedia({ audio: true })
      .then(function (s) { stopStream(s); return true; })
      .catch(function () { return false; });
  }

  // Demande MICRO + CAMERA - pour appel vidéo
  function askCallPermissions() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.resolve(false);
    return navigator.mediaDevices.getUserMedia({ audio: true, video: true })
      .then(function (s) { stopStream(s); return true; })
      .catch(function () {
        // Si vidéo refusée, on réessaie juste audio
        return navigator.mediaDevices.getUserMedia({ audio: true })
          .then(function (s) { stopStream(s); return true; })
          .catch(function () { return false; });
      });
  }

  // Demande NOTIFICATIONS - pour bannière en haut comme WhatsApp
  function askNotifications() {
    if (!("Notification" in window)) return Promise.resolve("denied");
    if (Notification.permission === "default") {
      return Notification.requestPermission();
    }
    return Promise.resolve(Notification.permission);
  }

  // Demande tout d'un coup, à appeler après connexion, sur un bouton "Activer tout"
  function askAll() {
    return askNotifications().then(function () {
      return true;
    });
  }

  // On expose pour calls.js et pour les boutons Appeler
  window.GenesixAskMic = askMic;
  window.GenesixAskCallPermissions = askCallPermissions;
  window.GenesixAskNotifications = askNotifications;
  window.GenesixAskAllPermissions = askAll;

  window.GenesixPWA = {
    enableNotifications: enable,
    askMic: askMic,
    askCallPermissions: askCallPermissions,
    askNotifications: askNotifications,
    askAllPermissions: askAll,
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
    },
    testCallNotification: function () {
      if (!supported || Notification.permission !== "granted") return Promise.resolve(false);
      return navigator.serviceWorker.ready.then(function (reg) {
        return reg.showNotification("Appel GENESIX - Test", {
          body: "Quelqu'un t'appelle...",
          icon: "icon-192.png",
          badge: "icon-192.png",
          tag: "genesix-call-test",
          renotify: true,
          requireInteraction: true,
          vibrate: [500, 300, 500, 300, 500],
          actions: [
            { action: "answer", title: "Décrocher" },
            { action: "decline", title: "Refuser" }
          ],
          data: { link: "calls.html", type: "call" }
        }).then(function () { return true; });
      });
    }
  };
})();
