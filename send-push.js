/* GENESIX — envoi des notifications (fonction serveur Vercel, aucune dépendance).
   Variable d'environnement obligatoire sur Vercel : FIREBASE_SERVICE_ACCOUNT
   (le contenu complet du fichier JSON du compte de service). Ne JAMAIS la mettre dans le code.

   Le client envoie seulement des identifiants. Le texte, l'expéditeur et les
   destinataires sont relus dans la base : impossible d'envoyer une fausse notification. */
"use strict";
const crypto = require("crypto");

const PROJECT_ID = "davbot-v2";
const DB_URL = "https://davbot-v2-default-rtdb.firebaseio.com";
const ROOT = "genesix";
const CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const MAX_AGE_MS = 2 * 60 * 1000;

const b64 = (v) => Buffer.from(v).toString("base64url");
const fail = (status, message) => Object.assign(new Error(message), { status });
const validId = (v) => typeof v === "string" && /^[A-Za-z0-9_-]{1,200}$/.test(v);

/* ---------- qui appelle ? (jeton Firebase de l'utilisateur) ---------- */
let certs = null, certsUntil = 0;
async function verifyUser(header) {
  const token = String(header || "").replace(/^Bearer /, "");
  const parts = token.split(".");
  if (parts.length !== 3) throw fail(401, "Connexion requise");
  let head, body;
  try {
    head = JSON.parse(Buffer.from(parts[0], "base64url"));
    body = JSON.parse(Buffer.from(parts[1], "base64url"));
  } catch (e) { throw fail(401, "Jeton illisible"); }
  if (!certs || Date.now() > certsUntil) {
    const res = await fetch(CERTS_URL);
    if (!res.ok) throw fail(502, "Certificats Google indisponibles");
    certs = await res.json();
    certsUntil = Date.now() + 3600 * 1000;
  }
  const cert = head.alg === "RS256" && certs[head.kid];
  const now = Date.now() / 1000;
  const ok = cert &&
    crypto.verify("RSA-SHA256", Buffer.from(parts[0] + "." + parts[1]), cert, Buffer.from(parts[2], "base64url")) &&
    body.aud === PROJECT_ID && body.iss === "https://securetoken.google.com/" + PROJECT_ID &&
    body.exp > now && typeof body.sub === "string" && body.sub;
  if (!ok) throw fail(401, "Jeton refusé");
  return body.sub;
}

/* ---------- accès administrateur (compte de service) ---------- */
let access = null, accessUntil = 0;
async function accessToken() {
  if (access && Date.now() < accessUntil) return access;
  let sa;
  try { sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT); } catch (e) {}
  if (!sa || !sa.client_email || !sa.private_key) throw fail(500, "FIREBASE_SERVICE_ACCOUNT manquante ou invalide sur Vercel");
  const now = Math.floor(Date.now() / 1000);
  const claim = b64(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600
  }));
  const signature = crypto.sign("RSA-SHA256", Buffer.from(claim), sa.private_key).toString("base64url");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: claim + "." + signature }).toString()
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) throw fail(500, "Compte de service refusé par Google");
  access = data.access_token;
  accessUntil = Date.now() + 50 * 60 * 1000;
  return access;
}

async function db(path, method, body) {
  const res = await fetch(DB_URL + "/" + ROOT + "/" + path + ".json", {
    method: method || "GET",
    headers: { Authorization: "Bearer " + (await accessToken()) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!res.ok) throw fail(502, "Lecture de la base impossible (" + res.status + ")");
  return res.json();
}

async function nameOf(uid) {
  const [first, last, display] = await Promise.all(["prenom", "nom", "displayName"].map((k) => db("users/" + uid + "/" + k)));
  return display || [first, last].filter(Boolean).join(" ") || "Membre GENESIX";
}

async function photoOf(uid) {
  const [a, b] = await Promise.all(["photoURL", "photo"].map((k) => db("users/" + uid + "/" + k)));
  return String(a || b || "").startsWith("https://") ? a || b : "";
}

/* ---------- jeton des boutons de notification (Répondre / Lu / Silence / Refuser) ----------
   Signé par le serveur : il ne vaut que pour ce destinataire et cette discussion. */
function hmacKey() {
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  return crypto.createHash("sha256").update("genesix-action:" + sa.private_key).digest();
}
const mac = (text) => crypto.createHmac("sha256", hmacKey()).update(text).digest("base64url");
function makeAction(u, k, id) {
  const payload = b64(JSON.stringify({ u, k, id, exp: Date.now() + 7 * 86400 * 1000 }));
  return payload + "." + mac(payload);
}
function readAction(token) {
  const [payload, sig] = String(token || "").split(".");
  const good = payload && sig && Buffer.from(mac(payload));
  if (!good || good.length !== Buffer.from(sig).length || !crypto.timingSafeEqual(good, Buffer.from(sig))) throw fail(401, "Action refusée");
  const a = JSON.parse(Buffer.from(payload, "base64url"));
  if (a.exp < Date.now()) throw fail(401, "Action expirée");
  return a;
}

/* ---------- envoi à tous les appareils d'un membre ---------- */
async function sendTo(uid, from, data, ttl) {
  if (await db("users/" + uid + "/blockedUsers/" + from)) return 0;
  if (data.type === "message" && data.chatId && (await db("users/" + uid + "/muted/" + data.chatId))) return 0;
  const devices = (await db("users/" + uid + "/fcmTokens")) || {};
  const bearer = "Bearer " + (await accessToken());
  const forUser = Object.assign({}, data);
  if (data.kind) forUser.action = makeAction(uid, data.kind, data.chatId || data.callId);
  const seen = new Set();
  const results = await Promise.all(Object.entries(devices).map(async ([id, device]) => {
    const token = device && device.token;
    if (!token || seen.has(token)) return 0;
    seen.add(token);
    const res = await fetch("https://fcm.googleapis.com/v1/projects/" + PROJECT_ID + "/messages:send", {
      method: "POST",
      headers: { Authorization: bearer, "Content-Type": "application/json" },
      body: JSON.stringify({ message: Object.assign({ token, data: forUser }, device.platform === "android"
        ? { android: { priority: "HIGH", ttl: ttl + "s" } }
        : { webpush: { headers: { Urgency: "high", TTL: String(ttl) } } }) })
    });
    if (res.ok) return 1;
    const text = await res.text();
    if (res.status === 404 || /UNREGISTERED/.test(text)) await db("users/" + uid + "/fcmTokens/" + id, "DELETE").catch(() => {});
    else console.warn("FCM", res.status, text.slice(0, 300));
    return 0;
  }));
  return results.reduce((a, b) => a + b, 0);
}

const preview = (m) => m.type === "image" ? "📷 Photo" : m.type === "video" ? "🎬 Vidéo" : m.type === "audio" ? "🎙 Message vocal"
  : m.type === "file" ? "📎 Fichier" : String(m.text || "Nouveau message").slice(0, 120);
const fresh = (at) => Math.abs(Date.now() - Number(at || 0)) < MAX_AGE_MS;
const members = (o) => Object.keys(o || {}).filter((u) => o[u]).slice(0, 200);

/* ---------- que faut-il envoyer ? ---------- */
async function plan(uid, body) {
  const { type } = body;

  if (type === "message") {
    if (!validId(body.conversationId) || !validId(body.messageId)) throw fail(400, "Identifiants invalides");
    const base = "conversations/" + body.conversationId;
    const list = members(await db(base + "/members"));
    const m = await db(base + "/messages/" + body.messageId);
    if (!list.includes(uid) || !m || m.from !== uid || !fresh(m.createdAt)) throw fail(403, "Message refusé");
    return { to: list.filter((u) => u !== uid), ttl: 86400, data: {
      type: "message", title: await nameOf(uid), body: preview(m), icon: await photoOf(uid),
      kind: "p", chatId: body.conversationId,
      tag: "gx-msg-" + body.conversationId, link: "conversation.html?uid=" + encodeURIComponent(uid) } };
  }

  if (type === "group") {
    if (!validId(body.groupId) || !validId(body.messageId)) throw fail(400, "Identifiants invalides");
    const base = "groups/" + body.groupId;
    const list = members(await db(base + "/members"));
    const m = await db(base + "/messages/" + body.messageId);
    if (!list.includes(uid) || !m || m.senderUid !== uid || !fresh(m.createdAt)) throw fail(403, "Message refusé");
    const group = (await db(base + "/name")) || "Groupe GENESIX";
    return { to: list.filter((u) => u !== uid), ttl: 86400, data: {
      type: "message", title: group, body: (await nameOf(uid)) + " : " + preview(m),
      icon: String((await db(base + "/photo")) || "").startsWith("https://") ? await db(base + "/photo") : "",
      kind: "g", chatId: body.groupId,
      tag: "gx-group-" + body.groupId, link: "groupe_conversation.html?groupId=" + encodeURIComponent(body.groupId) } };
  }

  if (type === "call" || type === "group_call" || type === "call_end") {
    if (!validId(body.callId)) throw fail(400, "Identifiant invalide");
    const group = type === "group_call" || body.group === true;
    const c = await db((group ? "groupCalls/" : "calls/") + body.callId);
    if (!c || c.from !== uid && !(type === "group_call" && c.members && c.members[uid])) throw fail(403, "Appel refusé");
    const name = await nameOf(uid);
    const to = group ? members(c.members).filter((u) => u !== uid) : [c.to];
    const video = c.type === "video";

    if (type === "call_end") {
      if (!group && c.answer) return { to: [], ttl: 0, data: {} };
      return { to, ttl: 3600, data: { type: "call_end", callId: body.callId, title: group ? c.groupName || "Groupe GENESIX" : name,
        body: video ? "Appel vidéo manqué" : "Appel vocal manqué", link: "appels.html" } };
    }
    const active = type === "call" ? c.status === "ringing" && fresh(c.createdAt) : c.status === "active";
    if (!active) throw fail(403, "Appel terminé");
    if (type === "group_call" && !to.includes(body.to)) throw fail(403, "Destinataire refusé");
    return { to: type === "group_call" ? [body.to] : to, ttl: 35, data: {
      type: "call", callId: body.callId, link: "appels.html", icon: await photoOf(uid),
      video: video ? "1" : "0", kind: group ? "gc" : "c",
      title: type === "group_call" ? c.groupName || "Groupe GENESIX" : name,
      body: type === "group_call" ? name + " lance un appel de groupe" : (video ? "Appel vidéo entrant" : "Appel vocal entrant") } };
  }

  throw fail(400, "Type inconnu");
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST uniquement" });
  try {
    const uid = await verifyUser(req.headers.authorization);
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    if (await db("bans/" + uid)) throw fail(403, "Compte bloqué");
    const job = await plan(uid, body);
    const counts = await Promise.all(job.to.filter(validId).map((u) => sendTo(u, uid, job.data, job.ttl)));
    res.status(200).json({ sent: counts.reduce((a, b) => a + b, 0) });
  } catch (e) {
    if (!e.status) console.error(e);
    res.status(e.status || 500).json({ error: e.status ? e.message : "Erreur interne" });
  }
}

module.exports = handler;
module.exports.shared = { db, sendTo, nameOf, readAction, fail, validId, members };
