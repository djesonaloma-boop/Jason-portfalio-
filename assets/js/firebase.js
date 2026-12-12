
/* =====================================================
   GENESIX — FIREBASE CONFIGURATION
   Créé par Jason Aloma 🇨🇩
   Kinshasa — RDC
   ===================================================== */

import { initializeApp, getApp, getApps } from
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  sendPasswordResetEmail
} from
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getDatabase,
  ref as firebaseRef,
  get,
  set,
  update,
  push,
  remove,
  onValue,
  onChildAdded,
  onChildChanged,
  onChildRemoved,
  query,
  orderByKey,
  limitToLast,
  increment,
  serverTimestamp
} from
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from
  "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";


/* =====================================================
   CONFIGURATION FIREBASE
   ===================================================== */

const firebaseConfig = {
  apiKey: "REMPLACE_PAR_TON_API_KEY",
  authDomain: "davbot-v2.firebaseapp.com",
  databaseURL: "https://davbot-v2-default-rtdb.firebaseio.com",
  projectId: "davbot-v2",
  storageBucket: "davbot-v2.firebasestorage.app",
  messagingSenderId: "REMPLACE_PAR_TON_MESSAGING_SENDER_ID",
  appId: "REMPLACE_PAR_TON_APP_ID",
  measurementId: "REMPLACE_PAR_TON_MEASUREMENT_ID"
};


/* =====================================================
   INITIALISATION
   ===================================================== */

const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const database = getDatabase(app);
export const db = database;
export const storage = getStorage(app);


/* =====================================================
   RACINE DE LA BASE DE DONNÉES
   Tous les chemins RTDB commencent par genesix/
   ===================================================== */

export const DB_ROOT = "genesix";

export function ref(path = "") {
  const cleanPath = String(path).replace(/^\/+|\/+$/g, "");

  return firebaseRef(
    database,
    cleanPath
      ? `${DB_ROOT}/${cleanPath}`
      : DB_ROOT
  );
}


/* =====================================================
   OUTILS DE CONVERSATION
   ===================================================== */

export function conversationIdFor(uid1, uid2) {
  if (!uid1 || !uid2) {
    throw new Error("Identifiants des utilisateurs manquants.");
  }

  return [String(uid1), String(uid2)].sort().join("_");
}


/* =====================================================
   ENVOI DE FICHIERS : PHOTOS, AUDIO ET MÉDIAS
   ===================================================== */

export async function uploadUserFile(file, folder = "media") {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Connexion requise.");
  }

  if (!file) {
    throw new Error("Aucun fichier sélectionné.");
  }

  const maxSize = 20 * 1024 * 1024;

  if (file.size > maxSize) {
    throw new Error("Le fichier dépasse la limite de 20 Mo.");
  }

  const allowedTypes = [
    "image/",
    "audio/"
  ];

  const isAllowed = allowedTypes.some(type =>
    String(file.type || "").startsWith(type)
  );

  if (!isAllowed) {
    throw new Error("Format non autorisé. Utilise une image ou un fichier audio.");
  }

  const safeName = String(file.name || "fichier")
    .replace(/[^\w.\-]+/g, "_");

  const safeFolder = String(folder)
    .replace(/^\/+|\/+$/g, "")
    .replace(/\.\./g, "");

  const path =
    `genesix/${user.uid}/${safeFolder}/${Date.now()}_${safeName}`;

  const fileRef = storageRef(storage, path);

  await uploadBytes(fileRef, file, {
    contentType: file.type || "application/octet-stream"
  });

  return await getDownloadURL(fileRef);
}


/* =====================================================
   SUPPRIMER UN FICHIER STORAGE
   ===================================================== */

export async function deleteUserFile(url) {
  if (!auth.currentUser) {
    throw new Error("Connexion requise.");
  }

  if (!url) return;

  const fileRef = storageRef(storage, url);
  await deleteObject(fileRef);
}


/* =====================================================
   CRÉATION DE COMPTE
   ===================================================== */

export async function registerUser(email, password, profile = {}) {
  const credential = await createUserWithEmailAndPassword(
    auth,
    email,
    password
  );

  const user = credential.user;

  const userData = {
    uid: user.uid,
    email: user.email,
    nom: profile.nom || "",
    postNom: profile.postNom || "",
    prenom: profile.prenom || "",
    pays: profile.pays || "",
    dateNaissance: profile.dateNaissance || "",
    telephone: profile.telephone || "",
    photo: "",
    bio: "",
    online: true,
    createdAt: Date.now()
  };

  await set(ref(`users/${user.uid}`), userData);

  await set(ref(`publicProfiles/${user.uid}`), {
    uid: user.uid,
    nom: userData.nom,
    postNom: userData.postNom,
    prenom: userData.prenom,
    photo: "",
    online: true
  });

  return credential;
}


/* =====================================================
   CONNEXION
   ===================================================== */

export async function loginUser(email, password) {
  return await signInWithEmailAndPassword(
    auth,
    email,
    password
  );
}


/* =====================================================
   DÉCONNEXION
   ===================================================== */

export async function logoutUser() {
  const user = auth.currentUser;

  if (user) {
    await update(ref(`users/${user.uid}`), {
      online: false,
      lastSeen: Date.now()
    });

    await update(ref(`publicProfiles/${user.uid}`), {
      online: false
    });
  }

  return await signOut(auth);
}


/* =====================================================
   PROFIL UTILISATEUR
   ===================================================== */

export async function updateUserProfile(uid, data) {
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error("Accès refusé.");
  }

  await update(ref(`users/${uid}`), data);

  const publicData = {};

  if (data.nom !== undefined) publicData.nom = data.nom;
  if (data.postNom !== undefined) publicData.postNom = data.postNom;
  if (data.prenom !== undefined) publicData.prenom = data.prenom;
  if (data.photo !== undefined) publicData.photo = data.photo;
  if (data.online !== undefined) publicData.online = data.online;

  if (Object.keys(publicData).length) {
    await update(ref(`publicProfiles/${uid}`), publicData);
  }
}


/* =====================================================
   MOT DE PASSE OUBLIÉ
   ===================================================== */

export async function resetPassword(email) {
  return await sendPasswordResetEmail(auth, email);
}


/* =====================================================
   EXPORTS FIREBASE AUTH
   ===================================================== */

export {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  sendPasswordResetEmail
};


/* =====================================================
   EXPORTS REALTIME DATABASE
   ===================================================== */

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
  query,
  orderByKey,
  limitToLast,
  increment,
  serverTimestamp
};


/* =====================================================
   EXPORTS FIREBASE STORAGE
   ===================================================== */

export {
  storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject
};


/* =====================================================
   FIN — GENESIX
   Jason Aloma 🇨🇩
   ===================================================== */
