// GENESIX : enregistrement PWA + bouton d'installation
if ("serviceWorker" in navigator) {
  addEventListener("load", () => navigator.serviceWorker.register("firebase-messaging-sw.js").catch(console.warn));
}
addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  document.getElementById("pwa-install")?.remove();
  const b = document.createElement("button");
  b.id = "pwa-install";
  b.textContent = "Installer GENESIX";
  b.style.cssText = "position:fixed;top:calc(10px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:99999;padding:10px 18px;border:0;border-radius:99px;background:#7c5cff;color:#fff;font-weight:700";
  b.onclick = async () => { b.remove(); e.prompt(); };
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 12000);
});
addEventListener("appinstalled", () => document.getElementById("pwa-install")?.remove());
