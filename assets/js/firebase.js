
/* ==========================================================================
   GENESIX — FIREBASE COMPLET
   Créé par Jason Aloma 🇨🇩
   Projet Firebase : davbot-v2

   Services :
   Authentication · Realtime Database · Cloudinary
   Messaging · Analytics

   Fichier : assets/js/firebase.js

   Toutes les données GENESIX sont isolées sous :
   genesix/

   IMPORTANT :
   Ne jamais placer une clé privée Firebase Admin dans ce fichier.
   ========================================================================== */

const V = "10.14.1";
const CDN = `https://www.gstatic.com/firebasejs/${V}/`;

/* ==========================================================================
   IMPORTS FIREBASE
   ========================================================================== */

import {
  initializeApp,
  getApps,
  getApp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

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

/* ==========================================================================
   CONFIGURATION FIREBASE — DAVBOT-V2
   ========================================================================== */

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

export const VAPID_KEY =
  "BMXU4dPCk5dG3Jpu3CtgxOsIrvrIwH7QJcrhN0jzFxFWbZxpqR-7VSb2qhAG57-W52TOn6QmOmYA3Eo1lGPr8sk";

/* ==========================================================================
   RACINE DE LA BASE DE DONNÉES
   ========================================================================== */

export const DB_ROOT = "genesix";

/* ==========================================================================
   INITIALISATION
   ========================================================================== */

export const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getDatabase(app);
export const storage = getStorage(app);

auth.languageCode = "fr";

/* ==========================================================================
   RÉFÉRENCE DATABASE AVEC PRÉFIXE AUTOMATIQUE

   ref(db, "users/123")
   devient :
   genesix/users/123

   Ne pas ajouter genesix/ dans les pages HTML.
   ========================================================================== */

export function ref(database, path = "") {
  const clean = String(path ?? "").replace(/^\/+|\/+$/g, "");
  const full = [DB_ROOT, clean].filter(Boolean).join("/");
  return rawRef(database, full);
}

/* ==========================================================================
   IDENTIFIANT DE CONVERSATION
   ========================================================================== */

export function conversationIdFor(uidA, uidB) {
  return [String(uidA), String(uidB)].sort().join("_");
}

/* ==========================================================================
   GESTION DES ERREURS
   ========================================================================== */

export function authErrorMessage(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "");

  const errors = {
    "auth/invalid-email":
      "Adresse e-mail invalide.",

    "auth/user-disabled":
      "Ce compte a été désactivé.",

    "auth/user-not-found":
      "Aucun compte ne correspond à cette adresse.",

    "auth/wrong-password":
      "Mot de passe incorrect.",

    "auth/invalid-credential":
      "Adresse e-mail ou mot de passe incorrect.",

    "auth/invalid-login-credentials":
      "Adresse e-mail ou mot de passe incorrect.",

    "auth/email-already-in-use":
      "Cette adresse e-mail possède déjà un compte.",

    "auth/weak-password":
      "Mot de passe trop faible. Utilise au moins 8 caractères.",

    "auth/too-many-requests":
      "Trop de tentatives. Réessaie plus tard.",

    "auth/network-request-failed":
      "Connexion Internet indisponible.",

    "auth/operation-not-allowed":
      "Active la connexion par e-mail dans Firebase Authentication.",

    "auth/admin-restricted-operation":
      "Les inscriptions sont désactivées dans Firebase.",

    "auth/internal-error":
      "Erreur interne Firebase. Vérifie la configuration de la clé API.",

    "auth/invalid-api-key":
      "La clé API Firebase est refusée.",

    "auth/app-not-authorized":
      "Cette application n'est pas autorisée par Firebase.",

    "auth/requires-recent-login":
      "Reconnecte-toi pour effectuer cette opération.",

    "auth/popup-closed-by-user":
      "La fenêtre de connexion a été fermée.",

    "auth/unauthorized-domain":
      "Ajoute ce domaine dans les domaines autorisés Firebase.",

    "PERMISSION_DENIED":
      "Accès refusé par les règles de Firebase Database.",

    "genesix/blocked":
      "Ton compte GENESIX est bloqué.",

    "genesix/profile-failed":
      "Le compte existe, mais le profil n'a pas été enregistré."
  };

  if (errors[code]) {
    if (code === "genesix/profile-failed") {
      const cause = error?.cause || {};
      return errors[code] +
        " Détail : " +
        String(cause.code || cause.message || "inconnu").slice(0, 100);
    }

    return errors[code];
  }

  if (/permission[_ ]denied/i.test(message)) {
    return errors.PERMISSION_DENIED;
  }

  return "Erreur Firebase : " + (code || message || "inconnue");
}

/* ==========================================================================
   SESSION PERSISTANTE
   ========================================================================== */

export async function keepSessionAlive() {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch (error) {
    console.warn("Persistance de session indisponible :", error);
  }
}

export async function logout() {
  await signOut(auth);
}

/* ==========================================================================
   APPAREILS CONNECTÉS
   ========================================================================== */

function deviceId() {
  try {
    let id = localStorage.getItem("genesix_device");

    if (!id) {
      id = "d" +
        Date.now().toString(36) +
        Math.random().toString(36).slice(2, 8);

      localStorage.setItem("genesix_device", id);
    }

    return id;
  } catch (error) {
    return "d" + Math.random().toString(36).slice(2, 10);
  }
}

function deviceInfo() {
  const ua = navigator.userAgent || "";

  const browser =
    /edg\//i.test(ua) ? "Edge" :
    /opr\/|opera/i.test(ua) ? "Opera" :
    /chrome|crios/i.test(ua) ? "Chrome" :
    /firefox|fxios/i.test(ua) ? "Firefox" :
    /safari/i.test(ua) ? "Safari" :
    "Navigateur";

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
    await update(
      ref(db, "users/" + user.uid + "/devices/" + deviceId()),
      deviceInfo()
    );
  } catch (error) {
    console.warn("Appareil non enregistré :", error);
  }
}

/* ==========================================================================
   PROFIL UTILISATEUR
   ========================================================================== */

async function createMissingProfile(user) {
  const displayName = user.displayName || "";
  const parts = displayName.split(" ");

  const profile = {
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
  };

  await set(ref(db, "users/" + user.uid), profile);
}

/* ==========================================================================
   CONNEXION
   ========================================================================== */

export async function loginWithEmail(email, password, remember = true) {
  await keepSessionAlive();

  const credential = await signInWithEmailAndPassword(
    auth,
    String(email).trim(),
    password
  );

  const user = credential.user;

  try {
    const snapshot = await get(ref(db, "users/" + user.uid));

    if (snapshot.exists() && snapshot.val().blocked === true) {
      await signOut(auth);

      const error = new Error("Compte bloqué");
      error.code = "genesix/blocked";
      throw error;
    }

    if (!snapshot.exists()) {
      await createMissingProfile(user);
    }
  } catch (error) {
    if (error.code === "genesix/blocked") throw error;
    console.warn("Vérification du profil :", error);
  }

  await registerDevice(user);

  try {
    await update(ref(db, "users/" + user.uid), {
      lastLoginAt: Date.now()
    });
  } catch (error) {
    console.warn("Dernière connexion non enregistrée :", error);
  }

  return user;
}

/* ==========================================================================
   INSCRIPTION
   ========================================================================== */

export async function registerWithEmail(profile, password) {
  await keepSessionAlive();

  const email = String(profile.email || "").trim();

  const credential = await createUserWithEmailAndPassword(
    auth,
    email,
    password
  );

  const user = credential.user;

  const displayName = [
    profile.firstName,
    profile.lastName
  ].filter(Boolean).join(" ");

  try {
    await updateProfile(user, { displayName });
  } catch (error) {
    console.warn("Nom de profil non actualisé :", error);
  }

  try {
    await sendEmailVerification(user);
  } catch (error) {
    console.warn("E-mail de vérification non envoyé :", error);
  }

  const record = {
    uid: user.uid,
    prenom: profile.firstName || "",
    nom: profile.lastName || "",
    displayName,
    email: user.email || email,
    telephone: profile.phone || "",
    dateNaissance: profile.birthDate || "",
    sexe: profile.gender || "",
    pays: profile.country || "",
    ville: profile.city || "",
    photoURL: "",
    bio: "",
    active: true,
    createdAt: Date.now(),
    lastLoginAt: Date.now()
  };

  try {
    await set(ref(db, "users/" + user.uid), record);
  } catch (error) {
    console.error("Erreur de création du profil :", error);

    const profileError = new Error("Profil non enregistré");
    profileError.code = "genesix/profile-failed";
    profileError.cause = error;

    throw profileError;
  }

  await registerDevice(user);

  return user;
}

/* ==========================================================================
   RÉINITIALISATION DU MOT DE PASSE
   ========================================================================== */

export async function resetPassword(email) {
  return sendPasswordResetEmail(auth, String(email).trim());
}

/* ==========================================================================
   CLOUDINARY — STOCKAGE DES FICHIERS GENESIX

   Images · Vidéos · Documents · Messages vocaux

   Configuration à vérifier dans Cloudinary :
   - Cloud name
   - Upload preset
   - Preset en mode Unsigned
   ========================================================================== */

const CLOUDINARY_CLOUD_NAME = "fxollvzv";
const CLOUDINARY_UPLOAD_PRESET = "genesix";

/* Compression des photos */

async function compressImage(file, maxSide = 1600, quality = 0.82) {
  try {
    if (
      !file ||
      !/^image\/(jpe?g|png|webp)$/i.test(file.type) ||
      file.size < 400 * 1024
    ) {
      return file;
    }

    const bitmap = await createImageBitmap(file);

    const scale = Math.min(
      1,
      maxSide / Math.max(bitmap.width, bitmap.height)
    );

    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0, width, height);

    bitmap.close?.();

    const blob = await new Promise(resolve => {
      canvas.toBlob(resolve, "image/jpeg", quality);
    });

    if (!blob || blob.size >= file.size) return file;

    const name = String(file.name || "photo")
      .replace(/\.[^.]+$/, "");

    return new File(
      [blob],
      name + ".jpg",
      { type: "image/jpeg" }
    );
  } catch (error) {
    console.warn("Compression ignorée :", error);
    return file;
  }
}

/* Envoi Cloudinary */

export async function uploadUserFile(file, folder = "media") {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Tu dois être connecté pour envoyer un fichier.");
  }

  if (!file) {
    throw new Error("Aucun fichier sélectionné.");
  }

  if (
    !CLOUDINARY_CLOUD_NAME ||
    CLOUDINARY_CLOUD_NAME === "TON_CLOUD_NAME" ||
    !CLOUDINARY_UPLOAD_PRESET
  ) {
    throw new Error("Configuration Cloudinary manquante.");
  }

  file = await compressImage(file);

  const safeName = String(file.name || "fichier")
    .replace(/[^\w.\-]+/g, "_");

  const form = new FormData();

  form.append("file", file, safeName);
  form.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  form.append(
    "folder",
    `genesix/${user.uid}/${folder}`
  );

  let response;

  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`,
      {
        method: "POST",
        body: form
      }
    );
  } catch (error) {
    throw new Error(
      "Connexion à Cloudinary impossible. Vérifie Internet et réessaie."
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.secure_url) {
    throw new Error(
      data.error?.message ||
      "Échec du téléchargement Cloudinary (" + response.status + ")."
    );
  }

  return data.secure_url;
}

/* ==========================================================================
   PRÉSENCE DES UTILISATEURS
   ========================================================================== */

export async function setUserOnline(user = auth.currentUser) {
  if (!user) return;

  const statusRef = ref(db, "status/" + user.uid);

  try {
    await onDisconnect(statusRef).set({
      state: "offline",
      online: false,
      lastSeen: serverTimestamp()
    });

    await set(statusRef, {
      state: "online",
      online: true,
      lastSeen: serverTimestamp()
    });
  } catch (error) {
    console.warn("Présence non actualisée :", error);
  }
}

/* ==========================================================================
   NOTIFICATIONS PUSH — FIREBASE CLOUD MESSAGING
   ========================================================================== */

export async function registerPushToken() {
  try {
    if (!auth.currentUser) return null;

    if (
      !("serviceWorker" in navigator) ||
      !("Notification" in window)
    ) {
      return null;
    }

    const messagingModule = await import(
      CDN + "firebase-messaging.js"
    );

    if (!(await messagingModule.isSupported())) {
      return null;
    }

    const permission =
      Notification.permission === "default"
        ? await Notification.requestPermission()
        : Notification.permission;

    if (permission !== "granted") return null;

    const registration = await navigator.serviceWorker.register(
      "/firebase-messaging-sw.js"
    );

    const messaging = messagingModule.getMessaging(app);

    const token = await messagingModule.getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration
    });

    if (!token) return null;

    await set(
      ref(
        db,
        "users/" +
        auth.currentUser.uid +
        "/fcmTokens/" +
        deviceId()
      ),
      {
        token,
        platform: "web",
        updatedAt: Date.now()
      }
    );

    return token;
  } catch (error) {
    console.warn("Notifications indisponibles :", error);
    return null;
  }
}

export async function onForegroundMessage(callback) {
  try {
    const messagingModule = await import(
      CDN + "firebase-messaging.js"
    );

    if (!(await messagingModule.isSupported())) {
      return () => {};
    }

    return messagingModule.onMessage(
      messagingModule.getMessaging(app),
      callback
    );
  } catch (error) {
    console.warn("Message push indisponible :", error);
    return () => {};
  }
}

/* ==========================================================================
   ANALYTICS
   ========================================================================== */

(async () => {
  try {
    const analyticsModule = await import(
      CDN + "firebase-analytics.js"
    );

    if (await analyticsModule.isSupported()) {
      analyticsModule.getAnalytics(app);
    }
  } catch (error) {
    console.warn("Analytics indisponible :", error);
  }
})();

/* ==========================================================================
   RÉEXPORTS — AUTHENTIFICATION
   ========================================================================== */

export {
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
};

/* ==========================================================================
   RÉEXPORTS — REALTIME DATABASE
   ========================================================================== */

export {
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
};

/* ==========================================================================
   RÉEXPORTS — FIREBASE STORAGE
   ========================================================================== */

export {
  storageRef,
  uploadBytes,
  uploadBytesResumable,
  uploadString,
  getDownloadURL,
  deleteObject,
  listAll
};

/* ==========================================================================
   INITIALISATION DE SESSION
   ========================================================================== */

keepSessionAlive();

/* ==========================================================================
   API GLOBALE POUR LES PAGES COMPATIBLES
   ========================================================================== */

try {
  window.GenesixFirebase = {
    app,
    auth,
    db,
    storage,

    ref,
    get,
    set,
    update,
    push,
    remove,

    onValue,
    onChildAdded,
    onChildChanged,
    onChildRemoved,
    onAuthStateChanged,

    loginWithEmail,
    registerWithEmail,
    logout,
    resetPassword,

    keepSessionAlive,
    registerDevice,
    setUserOnline,

    conversationIdFor,
    authErrorMessage,

    uploadUserFile,
    registerPushToken,
    onForegroundMessage
  };
} catch (error) {
  console.warn("API globale non disponible :", error);
}

/* ==========================================================================
   FIN FIREBASE GENESIX
   Créé par Jason Aloma 🇨🇩
   Kinshasa — RDC
   ========================================================================== */
