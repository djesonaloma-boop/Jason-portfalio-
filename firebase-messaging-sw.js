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
    icon: n.icon || "/icon-192.png",
    data: { link: d.link || "discussions.html" }
  });
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || "discussions.html";
  event.waitUntil(clients.openWindow(link));
});
