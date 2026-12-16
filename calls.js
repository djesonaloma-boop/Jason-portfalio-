/* GENESIX — appels vocaux et vidéo (WebRTC + Realtime Database).
   Chargé par firebase.js : un appel entrant sonne sur n'importe quelle page connectée. */
import { auth, db, ref, get, set, update, push, remove, onValue, onChildAdded,
  onAuthStateChanged, onDisconnect, conversationIdFor } from "./firebase.js";
import { ref as rawRef } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

/* Pour les réseaux mobiles (4G), ajoutez ici un serveur TURN :
   { urls: "turn:...", username: "...", credential: "..." } */
const ICE = [{ urls: "stun:stun.l.google.com:19302" }];
const RING_MS = 35000;

let me = null, call = null, ui = null, stopIncoming = null, stopOnline = null, stopMissed = null;

/* ---------- interface ---------- */
function build() {
  if (ui) return ui;
  const root = document.createElement("div");
  root.id = "gxCall";
  root.innerHTML = `<style>
#gxCall{display:none;position:fixed;inset:0;z-index:5000;background:#0b111b;color:#fff;font-family:Arial,sans-serif;flex-direction:column;align-items:center;justify-content:center;gap:12px}
#gxCall.show{display:flex}
#gxCall video{display:none;position:absolute;object-fit:cover}
#gxCall.video .gx-remote{display:block;inset:0;width:100%;height:100%}
#gxCall.video .gx-local{display:block;top:16px;right:16px;width:105px;height:145px;border-radius:14px;z-index:1}
#gxCall .gx-info{position:relative;text-align:center;text-shadow:0 1px 6px #000}
#gxCall img{width:130px;height:130px;border-radius:50%;object-fit:cover;margin-bottom:14px}
#gxCall.video.live img{display:none}
#gxCall b{display:block;font-size:23px}#gxCall small{display:block;color:#00cfff;margin-top:8px;font-size:14px}
#gxCall .gx-buttons{position:absolute;bottom:calc(30px + env(safe-area-inset-bottom));display:flex;gap:28px}
#gxCall button{width:66px;height:66px;border-radius:50%;border:0;font-size:26px;background:#2a303b;color:#fff;cursor:pointer}
#gxCall button.no{background:#ff1744}#gxCall button.yes{background:#22c55e}#gxCall button.off{background:#fff;color:#000}
</style>
<video class="gx-remote" autoplay playsinline></video><video class="gx-local" autoplay muted playsinline></video>
<audio class="gx-audio" autoplay></audio>
<div class="gx-info"><img alt=""><b></b><small></small></div><div class="gx-buttons"></div>`;
  document.body.appendChild(root);
  const q = (s) => root.querySelector(s);
  ui = { root, remote: q(".gx-remote"), local: q(".gx-local"), audio: q(".gx-audio"),
    photo: q("img"), name: q("b"), status: q("small"), buttons: q(".gx-buttons") };
  return ui;
}

function button(icon, label, cls, action) {
  const b = document.createElement("button");
  b.textContent = icon; b.title = label; b.className = cls; b.onclick = () => action(b);
  return b;
}

function screen(person, type, status, buttons) {
  const u = build();
  u.name.textContent = person.name; u.photo.src = person.photo; u.status.textContent = status;
  u.buttons.replaceChildren(...buttons);
  u.root.className = "show" + (type === "video" ? " video" : "");
}

function liveButtons() {
  return [
    button("🎤", "Micro", "", (b) => toggle("audio", b)),
    ...(call.type === "video" ? [button("📹", "Caméra", "", (b) => toggle("video", b))] : []),
    button("✖", "Terminer", "no", () => hangUp())
  ];
}

function toggle(kind, b) {
  if (!call || !call.stream) return;
  call.stream.getTracks().filter((t) => t.kind === kind).forEach((t) => { t.enabled = !t.enabled; b.classList.toggle("off", !t.enabled); });
}

/* ---------- sonnerie ---------- */
let audioCtx = null, ringLoop = null;
function unlockAudio() {
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) {}
}
/* Le navigateur n'autorise le son qu'après un premier toucher sur la page. */
document.addEventListener("pointerdown", unlockAudio);
function beep() {
  if (navigator.vibrate) navigator.vibrate([500, 200, 500]);
  unlockAudio();
  if (!audioCtx) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(audioCtx.destination);
  o.start(); o.stop(audioCtx.currentTime + 0.8);
}
function ring() { stopRing(); beep(); ringLoop = setInterval(beep, 1600); }
/* Tonalité entendue par celui qui appelle : « tuuut… tuuut… » */
function tone() {
  unlockAudio();
  if (!audioCtx) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
  o.frequency.value = 425;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2, t + 0.05);
  g.gain.setValueAtTime(0.2, t + 1.4); g.gain.linearRampToValueAtTime(0, t + 1.5);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(t); o.stop(t + 1.5);
}
function ringback() { stopRing(); tone(); ringLoop = setInterval(tone, 4000); }
function stopRing() { clearInterval(ringLoop); ringLoop = null; if (navigator.vibrate) navigator.vibrate(0); }

/* ---------- outils ---------- */
async function personOf(uid) {
  let p = {};
  try { p = (await get(ref(db, "users/" + uid))).val() || {}; } catch (e) {}
  const name = p.displayName || [p.prenom, p.nom].filter(Boolean).join(" ") || "Membre GENESIX";
  return { name, photo: p.photoURL || p.photo || "https://ui-avatars.com/api/?name=" + encodeURIComponent(name) + "&background=087bff&color=fff" };
}

function connect(current, mine, theirs) {
  const pc = new RTCPeerConnection({ iceServers: ICE });
  current.pc = pc;
  current.stream.getTracks().forEach((t) => pc.addTrack(t, current.stream));
  pc.ontrack = (e) => {
    const target = current.type === "video" ? ui.remote : ui.audio;
    target.srcObject = e.streams[0];
    target.play().catch(() => {});
  };
  pc.onicecandidate = (e) => { if (e.candidate) push(ref(db, "calls/" + current.id + "/" + mine), e.candidate.toJSON()).catch(() => {}); };
  pc.onconnectionstatechange = () => {
    if (call !== current) return;
    if (pc.connectionState === "connected") { ui.status.textContent = "En appel"; ui.root.classList.add("live"); }
    if (pc.connectionState === "failed") { ui.status.textContent = "Connexion impossible sur ce réseau"; setTimeout(() => { if (call === current) hangUp(); }, 2500); }
  };
  current.pending = [];
  current.addCandidate = (c) => {
    if (!pc.remoteDescription) current.pending.push(c);
    else pc.addIceCandidate(c).catch(() => {});
  };
  current.stops.push(onChildAdded(ref(db, "calls/" + current.id + "/" + theirs), (s) => current.addCandidate(s.val())));
  return pc;
}

async function remoteDescription(current, description) {
  await current.pc.setRemoteDescription(description);
  current.pending.splice(0).forEach((c) => current.pc.addIceCandidate(c).catch(() => {}));
}

/* Ferme l'écran et libère le micro et la caméra (sans écrire dans la base). */
function close(message) {
  const current = call;
  call = null;
  stopRing();
  if (!current) return;
  clearTimeout(current.timer);
  current.stops.forEach((stop) => stop());
  if (current.pc) current.pc.close();
  if (current.stream) current.stream.getTracks().forEach((t) => t.stop());
  if (ui) {
    ui.remote.srcObject = ui.local.srcObject = ui.audio.srcObject = null;
    if (message) { ui.status.textContent = message; ui.buttons.replaceChildren(); setTimeout(() => { if (!call) ui.root.className = ""; }, 2000); }
    else ui.root.className = "";
  }
}

export async function hangUp(message) {
  const current = call;
  if (!current) return;
  const missed = current.outgoing && !current.answered;
  close(message);
  if (!current.created) return;
  try { await update(ref(db, "calls/" + current.id), { status: "ended" }); } catch (e) {}
  if (current.outgoing) { try { await remove(ref(db, "incomingCalls/" + current.other)); } catch (e) {} }
  if (missed) await missedMessage(current);
}

/* Trace « Appel manqué » dans la discussion. */
async function missedMessage(current) {
  const cid = conversationIdFor(me, current.other);
  const text = current.type === "video" ? "📹 Appel vidéo manqué" : "📞 Appel vocal manqué";
  const now = Date.now();
  try {
    try { await get(ref(db, "conversations/" + cid + "/members")); } catch (e) {}
    await update(ref(db, "conversations/" + cid + "/members"), { [me]: true, [current.other]: true }).catch(() => {});
    await set(push(ref(db, "conversations/" + cid + "/messages")), { from: me, type: "text", text, createdAt: now });
    const index = { type: "person", lastMessage: text, lastMessageAt: now, active: true };
    await update(ref(db, "userConversations/" + me + "/" + cid), { ...index, otherUid: current.other });
    await update(ref(db, "userConversations/" + current.other + "/" + cid), { ...index, otherUid: me, unreadCount: 1 });
  } catch (e) { console.warn("Appel manqué :", e); }
}

/* ---------- appel sortant ---------- */
export async function startCall(other, type = "audio") {
  if (call || !me || !other || other === me) return;
  const current = call = { other, type, outgoing: true, stops: [] };
  try {
    const blocked = (await get(ref(db, "users/" + other + "/blockedUsers/" + me))).exists() ||
      (await get(ref(db, "users/" + me + "/blockedUsers/" + other))).exists();
    if (blocked) { call = null; alert("Impossible d'appeler ce contact."); return; }
    const person = await personOf(other);
    current.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === "video" });
    if (call !== current) return current.stream.getTracks().forEach((t) => t.stop());
    screen(person, type, "Appel...", [button("✖", "Annuler", "no", () => hangUp())]);
    ui.local.srcObject = current.stream;
    ringback();
    /* En ligne : « Appel en cours » ; hors ligne : « Appel ». */
    current.stops.push(watchPresence(other, (online) => {
      if (call === current && !current.answered) ui.status.textContent = online ? "Appel en cours..." : "Appel...";
    }));

    current.id = push(ref(db, "calls")).key;
    const path = "calls/" + current.id;
    const now = Date.now();
    await set(ref(db, path), { from: me, to: other, type, status: "ringing", createdAt: now });
    current.created = true;
    const pc = connect(current, "candidatesCaller", "candidatesCallee");
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await update(ref(db, path), { offer: { type: offer.type, sdp: offer.sdp } });

    /* Noté « manqué » chez le destinataire tant qu'il n'a pas décroché. */
    await set(ref(db, "userCalls/" + other + "/" + current.id), { otherUid: me, type, status: "missed", createdAt: now });
    await set(ref(db, "userCalls/" + me + "/" + current.id), { otherUid: other, type, status: "outgoing", createdAt: now });
    try { await set(ref(db, "incomingCalls/" + other), { callId: current.id, from: me, at: now }); }
    catch (e) { current.answered = false; return hangUp("Ligne occupée"); }
    if (call !== current) return;

    current.stops.push(onValue(ref(db, path + "/status"), (s) => {
      if (call !== current) return;
      if (s.val() === "declined") { current.answered = true; close("Appel refusé"); remove(ref(db, "incomingCalls/" + other)).catch(() => {}); }
      else if (s.val() === "ended") close("Appel terminé");
    }));
    current.stops.push(onValue(ref(db, path + "/answer"), async (s) => {
      if (!s.val() || call !== current || current.answered) return;
      current.answered = true;
      clearTimeout(current.timer);
      stopRing();
      ui.status.textContent = "Connexion...";
      ui.buttons.replaceChildren(...liveButtons());
      await remoteDescription(current, s.val());
    }));
    current.timer = setTimeout(() => hangUp("Pas de réponse — appel manqué"), RING_MS);
  } catch (e) {
    console.error("Appel :", e);
    if (call === current) { close(); alert("Appel impossible : " + (e.code || e.message)); }
  }
}

/* ---------- appel entrant ---------- */
async function incoming(info) {
  if (call && call.id === info.callId) return;
  if (!info || !info.callId || Date.now() - info.at > RING_MS || call) return;
  const path = "calls/" + info.callId;
  const current = call = { id: info.callId, other: info.from, outgoing: false, created: true, stops: [] };
  let data;
  try { data = (await get(ref(db, path))).val(); } catch (e) {}
  if (!data || data.status !== "ringing" || !data.offer) { call = null; return; }
  current.type = data.type;
  const person = await personOf(info.from);

  const decline = async () => {
    close();
    try { await update(ref(db, path), { status: "declined" }); await remove(ref(db, "incomingCalls/" + me)); } catch (e) {}
  };
  const accept = async () => {
    stopRing();
    clearTimeout(current.timer);
    ui.buttons.replaceChildren();
    ui.status.textContent = "Connexion...";
    try {
      current.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: data.type === "video" });
      if (call !== current) return current.stream.getTracks().forEach((t) => t.stop());
      current.answered = true;
      ui.local.srcObject = current.stream;
      ui.buttons.replaceChildren(...liveButtons());
      const pc = connect(current, "candidatesCallee", "candidatesCaller");
      await remoteDescription(current, data.offer);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await update(ref(db, path), { status: "accepted", answer: { type: answer.type, sdp: answer.sdp } });
      await update(ref(db, "userCalls/" + me + "/" + current.id), { status: "incoming" });
      await remove(ref(db, "incomingCalls/" + me));
    } catch (e) {
      console.error("Réponse :", e);
      alert("Impossible de décrocher : " + (e.code || e.message));
      hangUp();
    }
  };

  screen(person, data.type, data.type === "video" ? "Appel vidéo entrant..." : "Appel vocal entrant...",
    [button("✖", "Refuser", "no", decline), button("📞", "Décrocher", "yes", accept)]);
  ring();
  current.stops.push(onValue(ref(db, path + "/status"), (s) => {
    if (call === current && s.val() === "ended") close(current.answered ? "Appel terminé" : "Appel manqué");
  }));
  current.timer = setTimeout(() => { if (call === current && !current.answered) close("Appel manqué"); }, RING_MS);
}

/* ---------- présence et pastille des appels manqués ---------- */
export function watchPresence(uid, callback) {
  return onValue(ref(db, "presence/" + uid + "/online"), (s) => callback(s.val() === true), () => {});
}

function badge(count) {
  const link = document.querySelector('.nav-item[href="appels.html"]');
  if (!link) return;
  let b = link.querySelector(".gx-badge");
  if (!b) {
    b = document.createElement("span");
    b.className = "gx-badge";
    b.style.cssText = "background:#ff1744;color:#fff;border-radius:9px;padding:1px 6px;font-size:10px";
    link.appendChild(b);
  }
  b.textContent = count; b.style.display = count ? "" : "none";
}

onAuthStateChanged(auth, (user) => {
  [stopIncoming, stopOnline, stopMissed].forEach((stop) => stop && stop());
  stopIncoming = stopOnline = stopMissed = null;
  if (!user) { close(); me = null; return; }
  me = user.uid;
  const presence = ref(db, "presence/" + me);
  stopOnline = onValue(rawRef(db, ".info/connected"), (s) => {
    if (s.val() !== true) return;
    onDisconnect(presence).set({ online: false, lastSeen: Date.now() })
      .then(() => set(presence, { online: true, lastSeen: Date.now() })).catch(() => {});
  });
  stopIncoming = onValue(ref(db, "incomingCalls/" + me), (s) => { if (s.val()) incoming(s.val()); },
    (e) => console.warn("Appels entrants refusés par les règles :", e));
  stopMissed = onValue(ref(db, "userCalls/" + me), (s) => {
    badge(Object.values(s.val() || {}).filter((c) => c && c.status === "missed" && !c.seen).length);
  }, () => {});
});

window.addEventListener("pagehide", () => { if (call && (call.outgoing || call.answered)) hangUp(); });
