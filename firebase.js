
/* ==========================================================================
   GENESIX — FIREBASE COMPLET
   Projet Firebase partagé avec Davbot : davbot-v2
   Services : Authentication · Realtime Database · Cloudinary (fichiers) · Messaging · Analytics

   Toutes les pages importent ce fichier :
     import { auth, db, ref, get, set, onAuthStateChanged } from "./assets/js/firebase.js";

   ⚠ Seule la configuration WEB (publique par conception) est ici.
     La clé privée du compte de service Davbot (backend/firebase.js) ne doit
     JAMAIS être copiée dans un site statique : elle donne les pleins pouvoirs.
   ========================================================================== */

const V = "10.14.1";
const CDN = `https://www.gstatic.com/firebasejs/${V}/`;

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signOut,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  updatePassword,
  verifyBeforeUpdateEmail,
  reauthenticateWithCredential,
  EmailAuthProvider,
  GoogleAuthProvider,
  signInWithPopup,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  deleteUser
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getDatabase,
  ref as rawRef,
  get,
  set,
  update,
  push,
  remove,
  onValue,
  onChildAdded,
  onChildChanged,
  onChildRemoved,
  off,
  child,
  query,
  orderByChild,
  orderByKey,
  orderByValue,
  limitToFirst,
  limitToLast,
  startAt,
  endAt,
  equalTo,
  serverTimestamp,
  increment,
  runTransaction,
  onDisconnect
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  uploadBytesResumable,
  uploadString,
  getDownloadURL,
  deleteObject,
  listAll
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";

/* -------------------------------------------------------------------------
   CONFIGURATION (identique à Davbot — projet davbot-v2)
   ------------------------------------------------------------------------- */
export const firebaseConfig = {
  apiKey: "AIzaSyARfWqt9-e7n9rA0ga7oFe4ovVBQMfSqrQ",
  authDomain: "davbot-v2.firebaseapp.com",
  databaseURL: "https://davbot-v2-default-rtdb.firebaseio.com",
  projectId: "davbot-v2",
  storageBucket: "davbot-v2.firebasestorage.app",
  messagingSenderId: "985135112738",
  appId: "1:985135112738:web:fb66e5f5d7f9f912d7607b",
  measurementId: "G-5S0NQQ85RK"
};

/* Clé VAPID web push (identique à Davbot, web-push.js) */
export const VAPID_KEY =
  "BMXU4dPCk5dG3Jpu3CtgxOsIrvrIwH7QJcrhN0jzFxFWbZxpqR-7VSb2qhAG57-W52TOn6QmOmYA3Eo1lGPr8sk";

/* Genesix et Davbot partagent la même base : toutes les données Genesix sont
   rangées sous « genesix/ » pour ne jamais se mélanger avec celles de Davbot
   (users/<numéro>, friends, shops…). Mettre "" pour désactiver l'isolation. */
export const DB_ROOT = "genesix";

/* -------------------------------------------------------------------------
   INITIALISATION
   ------------------------------------------------------------------------- */
export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
export const storage = getStorage(app);

auth.languageCode = "fr";

/* ref(db, "users/abc") → genesix/users/abc ; ref(db) → genesix */
export function ref(database, path) {
  const clean = String(path == null ? "" : path).replace(/^\/+|\/+$/g, "");
  const full = [DB_ROOT, clean].filter(Boolean).join("/");
  return full ? rawRef(database, full) : rawRef(database);
}

/* -------------------------------------------------------------------------
   RÉEXPORTS (tout ce que les pages peuvent demander)
   ------------------------------------------------------------------------- */
export {
  // Auth
  onAuthStateChanged, signOut, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, sendEmailVerification, updateProfile, updatePassword,
  verifyBeforeUpdateEmail, reauthenticateWithCredential, EmailAuthProvider,
  GoogleAuthProvider, signInWithPopup, setPersistence, browserLocalPersistence,
  browserSessionPersistence, deleteUser,
  // Realtime Database
  get, set, update, push, remove, onValue, onChildAdded, onChildChanged, onChildRemoved,
  off, child, query, orderByChild, orderByKey, orderByValue, limitToFirst, limitToLast,
  startAt, endAt, equalTo, serverTimestamp, increment, runTransaction, onDisconnect,
  // Storage
  storageRef, uploadBytes, uploadBytesResumable, uploadString, getDownloadURL,
  deleteObject, listAll
};

/* -------------------------------------------------------------------------
   MESSAGES D'ERREUR EN FRANÇAIS
   ------------------------------------------------------------------------- */
export function authErrorMessage(error) {
  const code = String((error && error.code) || "");
  const message = String((error && error.message) || "");
  const map = {
    "genesix/closed": "Les inscriptions sont momentanément fermées.",
    "genesix/blocked": "Ce compte a été bloqué.",
    "auth/invalid-email": "Adresse e-mail invalide.",
    "auth/user-disabled": "Ce compte a été désactivé.",
    "auth/user-not-found": "Aucun compte ne correspond à cette adresse e-mail.",
    "auth/wrong-password": "Mot de passe incorrect.",
    "auth/invalid-credential": "Adresse e-mail ou mot de passe incorrect.",
    "auth/invalid-login-credentials": "Adresse e-mail ou mot de passe incorrect.",
    "auth/email-already-in-use": "Un compte existe déjà avec cette adresse e-mail. Essayez de vous connecter.",
    "auth/weak-password": "Mot de passe trop faible (8 caractères minimum).",
    "auth/too-many-requests": "Trop de tentatives. Réessayez dans quelques minutes.",
    "auth/network-request-failed": "Connexion Internet indisponible. Vérifiez votre réseau.",
    "auth/operation-not-allowed":
      "La connexion par e-mail n'est pas activée. Activez-la dans Firebase → Authentication → Méthode de connexion.",
    "auth/admin-restricted-operation":
      "Les inscriptions sont désactivées pour ce projet. Vérifiez Firebase → Authentication → Paramètres.",
    "auth/internal-error":
      "Erreur interne de Firebase (auth/internal-error). Souvent liée aux restrictions de la clé API : vérifiez-les dans Google Cloud → Identifiants.",
    "auth/invalid-api-key":
      "La clé API Firebase est refusée. Vérifiez ses restrictions dans Google Cloud → Identifiants.",
    "auth/app-not-authorized":
      "Cette application n'est pas autorisée à utiliser Firebase Auth. Vérifiez les restrictions de la clé API.",
    "auth/requires-recent-login": "Pour votre sécurité, reconnectez-vous puis réessayez.",
    "auth/popup-closed-by-user": "Fenêtre fermée avant la fin de la connexion.",
    "auth/unauthorized-domain":
      "Ce domaine n'est pas autorisé. Ajoutez-le dans Firebase → Authentication → Paramètres → Domaines autorisés.",
    "PERMISSION_DENIED":
      "Accès refusé par les règles de la base de données. Vérifiez le bloc « genesix » dans Realtime Database → Règles.",
    "genesix/profile-failed":
      "Votre compte a bien été créé, mais son profil n'a pas pu être enregistré. Connectez-vous avec votre e-mail et votre mot de passe pour le finaliser."
  };

  if (code === "genesix/profile-failed") {
    const cause = (error && error.cause) || {};
    const detail = String(cause.code || cause.message || "inconnu").slice(0, 80);
    return map[code] + " (détail : " + detail + ")";
  }
  if (map[code]) return map[code];
  if (/permission[_ ]denied/i.test(message)) return map.PERMISSION_DENIED;

  // Erreur non prévue : son code est affiché pour pouvoir la diagnostiquer.
  const label = code || message.split(":")[0].slice(0, 60) || "inconnue";
  return "Une erreur est survenue (" + label + "). Veuillez réessayer.";
}

/* -------------------------------------------------------------------------
   APPAREIL (page « Appareils connectés »)
   ------------------------------------------------------------------------- */
function deviceId() {
  try {
    let id = localStorage.getItem("genesix_device");
    if (!id) {
      id = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      localStorage.setItem("genesix_device", id);
    }
    return id;
  } catch (e) {
    return "d" + Math.random().toString(36).slice(2, 10);
  }
}

function deviceInfo() {
  const ua = navigator.userAgent || "";
  const browser = /edg\//i.test(ua) ? "Edge" : /opr\/|opera/i.test(ua) ? "Opera"
    : /chrome|crios/i.test(ua) ? "Chrome" : /firefox|fxios/i.test(ua) ? "Firefox"
    : /safari/i.test(ua) ? "Safari" : "Navigateur";
  const mobile = /android|iphone|ipad|mobile/i.test(ua);
  return {
    name: (mobile ? "Téléphone" : "Ordinateur") + " · " + browser,
    browser,
    type: mobile ? "Téléphone" : "Ordinateur",
    lastActive: Date.now()
  };
}

export async function registerDevice(user) {
  if (!user) return;
  try {
    await update(ref(db, "users/" + user.uid + "/devices/" + deviceId()), deviceInfo());
  } catch (e) { /* non bloquant */ }
}

/* -------------------------------------------------------------------------
   SESSION PERSISTANTE + DÉCONNEXION VOLONTAIRE
   ------------------------------------------------------------------------- */
export async function keepSessionAlive() {
  try { await setPersistence(auth, browserLocalPersistence); } catch (e) { /* non bloquant */ }
}

/* Seul moyen de se déconnecter : action volontaire de l'utilisateur
   (bouton « Se déconnecter » des paramètres). */
export async function logout() {
  await signOut(auth);
}

/* Identifiant stable d'une discussion privée entre deux membres */
export function conversationIdFor(uidA, uidB) {
  return [String(uidA), String(uidB)].sort().join("_");
}

// Session locale dès le chargement de n'importe quelle page
keepSessionAlive();

/* -------------------------------------------------------------------------
   CONNEXION
   ------------------------------------------------------------------------- */
export async function loginWithEmail(email, password, remember = true) {
  /* La session reste ouverte dans tous les onglets et après fermeture du
     navigateur : seule une déconnexion volontaire (logout) la termine.
     Le paramètre « remember » est conservé pour compatibilité mais ignoré. */
  await keepSessionAlive();
  const cred = await signInWithEmailAndPassword(auth, String(email).trim(), password);
  const user = cred.user;
  let profileMissing = false;
  let banned = false;
  try { banned = (await get(ref(db, "bans/" + user.uid))).exists(); } catch (e) {}
  if (banned) {
    await signOut(auth);
    const err = new Error("Compte bloqué");
    err.code = "genesix/blocked";
    throw err;
  }
  try {
    const snap = await get(ref(db, "users/" + user.uid));
    profileMissing = !snap.exists();
    if (snap.exists() && snap.val().blocked === true) {
      await signOut(auth);
      const err = new Error("Compte bloqué");
      err.code = "genesix/blocked";
      throw err;
    }
  } catch (e) {
    if (e && e.code === "genesix/blocked") throw e;
  }
  if (profileMissing) await createMissingProfile(user);
  await registerDevice(user);
  try { await update(ref(db, "users/" + user.uid), { lastLoginAt: Date.now() }); } catch (e) {}
  return user;
}

/* Compte Auth sans profil (inscription interrompue) : on recrée un profil minimal
   pour que l'application fonctionne. L'utilisateur complète ensuite ses informations. */
async function createMissingProfile(user) {
  const displayName = user.displayName || "";
  const parts = displayName.split(" ");
  try {
    await set(ref(db, "users/" + user.uid), {
      uid: user.uid,
      prenom: parts[0] || "",
      nom: parts.slice(1).join(" "),
      displayName,
      email: user.email || "",
      telephone: "",
      dateNaissance: "",
      sexe: "",
      pays: "",
      ville: "",
      photoURL: user.photoURL || "",
      bio: "",
      active: true,
      createdAt: Date.now(),
      lastLoginAt: Date.now()
    });
  } catch (e) {
    console.warn("Profil non recréé :", e);
  }
}

/* -------------------------------------------------------------------------
   INSCRIPTION
   profile : { firstName,lastName,birthDate,gender,country,city,email,phone }
   Les champs sont enregistrés avec les noms que lisent les pages Genesix
   (prenom, nom, dateNaissance, sexe, pays, ville, telephone, displayName…).
   ------------------------------------------------------------------------- */
export async function registerWithEmail(profile, password) {
  let open = true;
  try { open = (await get(ref(db, "settings/registrationsOpen"))).val() !== false; } catch (e) {}
  if (!open) {
    const err = new Error("Inscriptions fermées");
    err.code = "genesix/closed";
    throw err;
  }
  await setPersistence(auth, browserLocalPersistence);
  const cred = await createUserWithEmailAndPassword(auth, String(profile.email).trim(), password);
  const user = cred.user;
  const displayName = [profile.firstName, profile.lastName].filter(Boolean).join(" ");

  try { await updateProfile(user, { displayName }); } catch (e) {}
  try { await sendEmailVerification(user); } catch (e) {}

  const record = {
    uid: user.uid,
    prenom: profile.firstName,
    nom: profile.lastName,
    displayName,
    email: user.email,
    telephone: profile.phone,
    dateNaissance: profile.birthDate,
    sexe: profile.gender,
    pays: profile.country,
    ville: profile.city,
    photoURL: "",
    bio: "",
    active: true,
    createdAt: Date.now(),
    lastLoginAt: Date.now()
  };

  try {
    await set(ref(db, "users/" + user.uid), record);
  } catch (e) {
    /* Le compte Auth est conservé (il n'est plus supprimé) : la connexion recrée
       le profil. L'erreur réelle est transmise à authErrorMessage pour diagnostic. */
    console.error("Profil non enregistré :", e);
    const err = new Error("Profil non enregistré");
    err.code = "genesix/profile-failed";
    err.cause = e;
    throw err;
  }

  await registerDevice(user);
  return user;
}

/* -------------------------------------------------------------------------
   ENVOI DE FICHIERS (Cloudinary) — retourne l'URL publique
   Images, vidéos, messages vocaux et documents.
   ⚠ Remplacez les deux valeurs ci-dessous (preset en mode « Unsigned »).
   ------------------------------------------------------------------------- */
const CLOUDINARY_CLOUD_NAME = "fxollvzv";
const CLOUDINARY_UPLOAD_PRESET = "genesix";

/* Réduit les grosses photos (max 1600 px, JPEG) avant l'envoi : plus rapide et plus fiable sur 4G. */
async function compressImage(file, maxSide = 1600, quality = 0.82) {
  try {
    if (!file || !/^image\/(jpe?g|png|webp)$/i.test(file.type) || file.size < 400 * 1024) return file;
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (!blob || blob.size >= file.size) return file;
    const base = String(file.name || "photo").replace(/\.[^.]+$/, "");
    return new File([blob], base + ".jpg", { type: "image/jpeg" });
  } catch (e) {
    return file;
  }
}

export async function uploadUserFile(file, folder = "media", onProgress) {
  const user = auth.currentUser;
  if (!user) throw new Error("Connexion requise.");
  if (CLOUDINARY_CLOUD_NAME === "TON_CLOUD_NAME" || !CLOUDINARY_UPLOAD_PRESET) {
    throw new Error("Cloudinary n'est pas encore configuré dans firebase.js.");
  }

  file = await compressImage(file);
  const safeName = String(file.name || "fichier").replace(/[^\w.\-]+/g, "_");
  const form = new FormData();
  form.append("file", file, safeName);
  form.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  form.append("folder", `genesix/${user.uid}/${folder}`);

  /* Limites de l'offre gratuite Cloudinary : vidéo/audio 100 Mo, image et document 10 Mo. */
  const isMedia = /^(video|audio)\//.test(file.type || "");
  const maxMb = isMedia ? 100 : 10;
  if (file.size > maxMb * 1024 * 1024) throw new Error("Fichier trop volumineux (maximum " + maxMb + " Mo).");

  /* XMLHttpRequest (et non fetch) pour afficher le pourcentage envoyé. */
  const send = () => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`);
    if (onProgress) xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch (e) {}
      if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) resolve(data.secure_url);
      else reject(new Error("Cloudinary : " + ((data.error && data.error.message) || "envoi échoué (" + xhr.status + ")")));
    };
    xhr.onerror = () => {
      const err = new Error("Impossible de joindre Cloudinary (connexion coupée ou bloquée). Réessaie avec le Wi-Fi.");
      err.network = true;
      reject(err);
    };
    xhr.send(form);
  });
  try {
    return await send();
  } catch (e) {
    if (!e.network) throw e;
    await new Promise((r) => setTimeout(r, 2000));
    return send();
  }
}

/* Lit tout de suite le fichier choisi en mémoire : sur Android, une photo stockée
   dans le cloud (Google Photos…) peut devenir illisible au moment de l'envoi. */
export async function loadFile(file) {
  const data = await file.arrayBuffer();
  if (!data.byteLength) throw new Error("Fichier vide");
  return new File([data], file.name || "fichier", { type: file.type });
}

/* -------------------------------------------------------------------------
   NOTIFICATIONS PUSH (Firebase Cloud Messaging) — facultatif
   Appeler registerPushToken() après un clic de l'utilisateur.
   Nécessite /firebase-messaging-sw.js à la racine du site.
   ------------------------------------------------------------------------- */
export async function registerPushToken() {
  try {
    if (!auth.currentUser) return null;
    if (!("serviceWorker" in navigator) || !("Notification" in window)) return null;
    const mod = await import(CDN + "firebase-messaging.js");
    if (!(await mod.isSupported())) return null;
    const permission = Notification.permission === "default"
      ? await Notification.requestPermission() : Notification.permission;
    if (permission !== "granted") return null;
    const reg = await navigator.serviceWorker.register("firebase-messaging-sw.js");
    const messaging = mod.getMessaging(app);
    const token = await mod.getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
    if (!token) return null;
    await set(ref(db, "users/" + auth.currentUser.uid + "/fcmTokens/" + deviceId()), {
      token, platform: "web", updatedAt: Date.now()
    });
    return token;
  } catch (e) {
    console.warn("Push indisponible :", e);
    return null;
  }
}

export async function onForegroundMessage(callback) {
  try {
    const mod = await import(CDN + "firebase-messaging.js");
    if (!(await mod.isSupported())) return () => {};
    return mod.onMessage(mod.getMessaging(app), callback);
  } catch (e) { return () => {}; }
}

/* -------------------------------------------------------------------------
   ANALYTICS (facultatif, chargé sans bloquer la page)
   ------------------------------------------------------------------------- */
(async () => {
  try {
    const mod = await import(CDN + "firebase-analytics.js");
    if (await mod.isSupported()) mod.getAnalytics(app);
  } catch (e) { /* ignoré */ }
})();

/* Pratique pour les scripts non-module : window.GenesixFirebase */
try {
  window.GenesixFirebase = { app, auth, db, storage, ref, loginWithEmail, registerWithEmail, logout, conversationIdFor,
    authErrorMessage, registerPushToken, uploadUserFile, registerDevice };
} catch (e) {}

/* Appels : la sonnerie doit fonctionner sur toutes les pages connectées. */
if (typeof document !== "undefined") import("./calls.js").catch((e) => console.warn("Appels indisponibles :", e));

/* -------------------------------------------------------------------------
   CONTRÔLES DE L'ADMINISTRATION (blocage, maintenance, annonce)
   ------------------------------------------------------------------------- */
let guardStops = [];
function guardBox(id, css, text) {
  let box = document.getElementById(id);
  if (!text) { if (box) box.remove(); return; }
  if (!box) {
    box = document.createElement("div");
    box.id = id;
    box.style.cssText = css;
    document.body.appendChild(box);
  }
  box.textContent = text;
}

if (typeof document !== "undefined" && !/admin\.html$/.test(location.pathname)) {
  onAuthStateChanged(auth, async (user) => {
    guardStops.forEach((stop) => stop());
    guardStops = [];
    if (!user) return;
    let isAdmin = false;
    try { isAdmin = (await get(ref(db, "admins/" + user.uid))).val() === true; } catch (e) {}

    guardStops.push(onValue(ref(db, "bans/" + user.uid), async (s) => {
      if (!s.exists()) return;
      await signOut(auth);
      alert("Ton compte GENESIX a été bloqué par l'administration.");
      location.replace("login.html");
    }, () => {}));

    guardStops.push(onValue(ref(db, "settings"), (s) => {
      const v = s.val() || {};
      guardBox("gxMaintenance",
        "position:fixed;inset:0;z-index:9999;background:#050914;color:#fff;display:grid;place-items:center;padding:30px;text-align:center;font:18px Arial",
        v.maintenance && !isAdmin ? "🛠️ GENESIX est en maintenance. Reviens un peu plus tard." : "");
      guardBox("gxAnnounce",
        "position:fixed;top:0;left:0;right:0;z-index:9998;background:#0877ee;color:#fff;padding:9px 14px;text-align:center;font:13px Arial",
        v.announcement ? "📢 " + v.announcement : "");
      const box = document.getElementById("gxAnnounce");
      if (box) box.onclick = () => box.remove();
    }, () => {}));
  });
}
