/* GENESIX — boutons de notification : Répondre, Marquer comme lu, Silence, Refuser.
   Appelé par l'application Android, même fermée. */
"use strict";
const { db, sendTo, nameOf, readAction, fail, validId, members } = require("./send-push.js").shared;

const put = (path, value) => db(path, "PUT", value);
const patch = (path, value) => db(path, "PATCH", value);

async function privateChat(a, op, text, requestId) {
  const base = "conversations/" + a.id;
  const list = members(await db(base + "/members"));
  if (!list.includes(a.u)) throw fail(403, "Discussion refusée");
  const other = list.find((u) => u !== a.u);
  const mine = "userConversations/" + a.u + "/" + a.id;
  if (op === "reply") {
    if (await db("users/" + other + "/blockedUsers/" + a.u) || await db("users/" + a.u + "/blockedUsers/" + other)) throw fail(403, "Contact bloqué");
    const now = Date.now();
    await put(base + "/messages/" + requestId, { from: a.u, text, createdAt: now, type: "text", status: "sent" });
    const index = { type: "person", lastMessage: text.slice(0, 80), lastMessageAt: now, active: true };
    await patch(mine, Object.assign({ otherUid: other, unreadCount: 0 }, index));
    await patch("userConversations/" + other + "/" + a.id, Object.assign({ otherUid: a.u, unreadCount: 1 }, index));
    await sendTo(other, a.u, { type: "message", title: await nameOf(a.u), body: text.slice(0, 120), kind: "p", chatId: a.id,
      tag: "gx-msg-" + a.id, link: "conversation.html?uid=" + encodeURIComponent(a.u) }, 86400);
  }
  const all = (await db(base + "/messages")) || {};
  const changes = {};
  Object.entries(all).slice(-50).forEach(([id, m]) => {
    if (m.from !== a.u) { changes[id + "/readBy/" + a.u] = true; changes[id + "/deliveredTo/" + a.u] = true; }
  });
  if (Object.keys(changes).length) await patch(base + "/messages", changes);
  await patch(mine, { unreadCount: 0 });
}

async function groupChat(a, op, text, requestId) {
  const base = "groups/" + a.id;
  const group = await db(base);
  if (!group || !group.members || !group.members[a.u]) throw fail(403, "Groupe refusé");
  if (op === "reply") {
    const admin = group.ownerUid === a.u || group.createdBy === a.u || group.members[a.u].role === "admin";
    const s = group.settings || {};
    if (!admin && (s.onlyAdminCanWrite || s.membersCanMessage === false)) throw fail(403, "Seul l'administrateur peut écrire");
    const now = Date.now(), senderName = await nameOf(a.u);
    await put(base + "/messages/" + requestId, { id: requestId, text, senderUid: a.u, senderName, createdAt: now, type: "text" });
    await patch(base, { lastMessage: text, lastMessageAt: now, updatedAt: now });
    const others = members(group.members).filter((u) => u !== a.u);
    await Promise.all(members(group.members).map((u) => patch("userGroups/" + u + "/" + a.id, { lastMessage: text, lastMessageAt: now })));
    await Promise.all(others.map((u) => sendTo(u, a.u, { type: "message", title: group.name || "Groupe GENESIX",
      body: senderName + " : " + text.slice(0, 120), kind: "g", chatId: a.id, tag: "gx-group-" + a.id,
      link: "groupe_conversation.html?groupId=" + encodeURIComponent(a.id) }, 86400)));
  }
  await patch("userGroups/" + a.u + "/" + a.id, { unreadCount: 0 });
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST uniquement" });
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const a = readAction(body.action);
    const op = body.op;
    if (!validId(a.u) || !validId(a.id)) throw fail(400, "Identifiant invalide");
    if (await db("bans/" + a.u)) throw fail(403, "Compte bloqué");

    if (op === "decline" && (a.k === "c" || a.k === "gc")) {
      if (a.k === "c") {
        const c = await db("calls/" + a.id);
        if (c && c.to === a.u && c.status === "ringing") await patch("calls/" + a.id, { status: "declined" });
      }
      const inc = await db("incomingCalls/" + a.u);
      if (inc && inc.callId === a.id) await db("incomingCalls/" + a.u, "DELETE");
    } else if ((a.k === "p" || a.k === "g") && op === "mute") {
      await put("users/" + a.u + "/muted/" + a.id, true);
    } else if ((a.k === "p" || a.k === "g") && (op === "read" || op === "reply")) {
      const text = String(body.text || "").trim().slice(0, 2000);
      if (op === "reply" && (!text || !validId(body.requestId))) throw fail(400, "Message vide");
      await (a.k === "p" ? privateChat : groupChat)(a, op, text, body.requestId);
    } else throw fail(400, "Action inconnue");
    res.status(200).json({ ok: true });
  } catch (e) {
    if (!e.status) console.error(e);
    res.status(e.status || 500).json({ error: e.status ? e.message : "Erreur interne" });
  }
};
