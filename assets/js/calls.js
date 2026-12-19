/* GENESIX — appels vocaux et vidéo, en privé et en groupe (WebRTC + Realtime Database).
   Chargé par firebase.js : un appel entrant sonne sur n'importe quelle page connectée.

   Écrans :
   - appel vocal  : toujours l'écran bleu GENESIX (logo, nom, « Appel vocal entrant… », Accepter / Refuser)
   - appel vidéo  : entrant = photo de l'appelant ; décroché = l'autre en grand, vous en miniature
   - groupe       : mêmes écrans ; en vidéo, une mosaïque des participants */
import { auth, db, ref, get, set, update, push, remove, onValue, onChildAdded,
  onAuthStateChanged, onDisconnect, conversationIdFor } from "./firebase.js";
import { ref as rawRef } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

/* Pour les réseaux mobiles (4G), ajoutez ici un serveur TURN :
   { urls: "turn:...", username: "...", credential: "..." } */
const ICE = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];
const RING_MS = 35000;
const GROUP_RING_MS = 45000;

let me = null, call = null, ui = null, stopIncoming = null, stopOnline = null, stopMissed = null;

/* ---------- icônes ---------- */
const I = {
  phone: '<svg viewBox="0 0 24 24"><path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 011 1V20a1 1 0 01-1 1C10.61 21 3 13.39 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1.02l-2.2 2.2z"/></svg>',
  hang: '<svg viewBox="0 0 24 24" style="transform:rotate(135deg)"><path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 011 1V20a1 1 0 01-1 1C10.61 21 3 13.39 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1.02l-2.2 2.2z"/></svg>',
  video: '<svg viewBox="0 0 24 24"><path d="M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z"/></svg>',
  mic: '<svg viewBox="0 0 24 24"><path d="M12 14a3 3 0 003-3V5a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V21h2v-3.08A7 7 0 0019 11h-2z"/></svg>',
  speaker: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0014 7.97v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>',
  add: '<svg viewBox="0 0 24 24"><path d="M15 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm-9-2V7H4v3H1v2h3v3h2v-3h3v-2H6zm9 4c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>',
  flip: '<svg viewBox="0 0 24 24"><path d="M20 4h-3.17L15 2H9L7.17 4H4a2 2 0 00-2 2v12a2 2 0 002 2h16a2 2 0 002-2V6a2 2 0 00-2-2zm-8 13a5 5 0 01-4.9-4H5l2.5-3 2.5 3H8.2a3.8 3.8 0 006.5 1.6l1.2 1.2A5 5 0 0112 17zm4.5-5L14 9h1.8A3.8 3.8 0 009.3 7.4L8.1 6.2A5 5 0 0119 11h2.5l-2.5 3-2.5-2z"/></svg>',
  fx: '<svg viewBox="0 0 24 24"><path d="M7.5 5.6L10 7 8.6 4.5 10 2 7.5 3.4 5 2l1.4 2.5L5 7zm12 9.8L17 14l1.4 2.5L17 19l2.5-1.4L22 19l-1.4-2.5L22 14zM22 2l-2.5 1.4L17 2l1.4 2.5L17 7l2.5-1.4L22 7l-1.4-2.5zm-7.63 5.29a1 1 0 00-1.41 0L1.29 18.96a1 1 0 000 1.41l2.34 2.34c.39.39 1.02.39 1.41 0L16.7 11.05a1 1 0 000-1.41l-2.33-2.35zm-1.03 5.49l-2.12-2.12 2.44-2.44 2.12 2.12-2.44 2.44z"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>'
};

/* Logo GENESIX (couronne + G) en SVG, sans dépendance. */
const LOGO = '<svg class="gx-logo" viewBox="0 0 200 170" aria-hidden="true"><defs>' +
  '<linearGradient id="gxg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9f2ff"/><stop offset=".45" stop-color="#5aa2ff"/><stop offset="1" stop-color="#1b4fe0"/></linearGradient></defs>' +
  '<path d="M52 40l14 22 16-34 18 36 18-36 16 34 14-22-8 34H60z" fill="none" stroke="url(#gxg)" stroke-width="5" stroke-linejoin="round"/>' +
  '<path d="M60 80h80" stroke="url(#gxg)" stroke-width="5" stroke-linecap="round"/>' +
  '<text x="100" y="152" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-style="italic" font-size="92" fill="url(#gxg)">G</text></svg>';
const MINI_LOGO = '<span class="gx-mini"><i>G</i></span>';

/* ---------- interface ---------- */
function build() {
  if (ui) return ui;
  const root = document.createElement("div");
  root.id = "gxCall";
  root.innerHTML = `<style>
#gxCall{display:none;position:fixed;inset:0;z-index:5000;background:#020617;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;overflow:hidden;-webkit-user-select:none;user-select:none}
#gxCall.show{display:block}
#gxCall svg{width:1em;height:1em;fill:currentColor;display:block}
#gxCall section{display:none;position:absolute;inset:0}
#gxCall.v-voice .gx-voice{display:flex;flex-direction:column;align-items:center;padding:calc(122px + env(safe-area-inset-top)) 6% calc(52px + env(safe-area-inset-bottom))}
#gxCall.v-video .gx-video{display:block}

/* boutons ronds communs */
#gxCall .gx-b{display:flex;flex-direction:column;align-items:center;gap:10px;min-width:64px}
#gxCall .gx-b button{border:0;border-radius:50%;color:#fff;cursor:pointer;display:grid;place-items:center;position:relative;-webkit-tap-highlight-color:transparent;transition:transform .15s,background .2s}
#gxCall .gx-b button:active{transform:scale(.92)}
#gxCall .gx-b span{font-size:14px;color:#e8eefc;text-align:center;white-space:nowrap}
#gxCall .gx-b .yes{background:radial-gradient(circle at 35% 30%,#4be07a,#1fa84a);box-shadow:0 0 0 10px rgba(34,197,94,.14),0 8px 26px rgba(34,197,94,.35)}
#gxCall .gx-b .no{background:radial-gradient(circle at 35% 30%,#ff5a5a,#d11a1a);box-shadow:0 0 0 10px rgba(239,68,68,.14),0 8px 26px rgba(239,68,68,.35)}
#gxCall .gx-b .ctl{background:rgba(255,255,255,.12);backdrop-filter:blur(8px)}
#gxCall .gx-b .ctl.on{background:#fff;color:#0b1220}
#gxCall .gx-b .ctl.off::after{content:"";position:absolute;width:62%;height:3px;background:currentColor;border-radius:2px;transform:rotate(-45deg);box-shadow:0 0 0 2px rgba(0,0,0,.35)}

/* ===== APPEL VOCAL : écran bleu GENESIX ===== */
#gxCall .gx-voice{background:radial-gradient(120% 70% at 50% 38%,#0b2468 0%,#06143f 40%,#020617 100%);text-align:center}
#gxCall .gx-voice::before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 50% 38%,rgba(40,110,255,.22),transparent 55%);pointer-events:none}
#gxCall .gx-brand{position:absolute;top:calc(60px + env(safe-area-inset-top));left:0;right:0;font-size:15px;letter-spacing:.7em;padding-left:.7em;color:#cfe0ff;font-weight:300}
#gxCall .gx-line{position:absolute;top:calc(98px + env(safe-area-inset-top));left:8%;right:8%;height:1px;background:linear-gradient(90deg,transparent,rgba(70,140,255,.55),transparent)}
#gxCall .gx-line::after{content:"";position:absolute;left:50%;top:-2px;width:5px;height:5px;border-radius:50%;background:#59a7ff;box-shadow:0 0 10px #59a7ff;transform:translateX(-50%)}
#gxCall .gx-mid{flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(18px,4vh,40px);position:relative}
#gxCall .gx-ring{position:relative;flex:none;width:min(60vw,34vh,300px);aspect-ratio:1;border-radius:50%;display:grid;place-items:center;
  background:radial-gradient(circle,#030a24 55%,#04102f);border:2px solid rgba(70,140,255,.8);box-shadow:0 0 40px rgba(40,110,255,.55),inset 0 0 40px rgba(40,110,255,.25)}
#gxCall .gx-ring::before,#gxCall .gx-ring::after{content:"";position:absolute;inset:-14%;border-radius:50%;border:1px solid rgba(70,140,255,.28);animation:gxPulse 2.6s ease-out infinite}
#gxCall .gx-ring::after{animation-delay:1.3s}
#gxCall.s-live .gx-ring::before,#gxCall.s-live .gx-ring::after{animation:none;opacity:.35}
@keyframes gxPulse{0%{transform:scale(.88);opacity:.9}100%{transform:scale(1.28);opacity:0}}
#gxCall .gx-ring .gx-logo{width:64%;height:auto;fill:none;margin-top:-8%;filter:drop-shadow(0 0 14px rgba(70,140,255,.6))}
#gxCall .gx-ring .gx-wm{position:absolute;bottom:17%;left:0;right:0;font-weight:800;font-size:clamp(20px,6.4vw,30px);letter-spacing:.02em;color:#dce9ff}
#gxCall .gx-ring .gx-wm b{color:#3b82ff;font-weight:800}
#gxCall .gx-ring .gx-tag{position:absolute;bottom:10%;left:0;right:0;font-size:clamp(8px,2.2vw,11px);letter-spacing:.28em;color:#7fa6e8}
#gxCall .gx-who{position:relative;width:100%;flex:none}
#gxCall .gx-who h1{margin:0;font-size:clamp(28px,8.4vw,40px);font-weight:800;line-height:1.1;text-shadow:0 2px 12px rgba(0,0,0,.4);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#gxCall .gx-status{margin:12px 0 0;font-size:clamp(18px,5.4vw,24px);color:#4fa3ff;font-variant-numeric:tabular-nums}
#gxCall .gx-pill{display:inline-flex;align-items:center;gap:10px;margin-top:clamp(12px,2.4vh,22px);padding:9px 18px 9px 10px;border-radius:14px;background:rgba(20,50,120,.38);border:1px solid rgba(70,140,255,.35);font-size:clamp(15px,4.4vw,19px);color:#cfe0ff}
#gxCall .gx-pill i{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;background:rgba(60,120,255,.25);color:#7db5ff;font-size:17px}
#gxCall .gx-pill b{color:#4fa3ff;font-weight:600}
#gxCall .gx-voice .gx-actions{position:relative;flex:none;width:100%;display:flex;justify-content:space-evenly;align-items:flex-start;margin-top:clamp(8px,2vh,24px)}
#gxCall .gx-voice .gx-b button{width:clamp(78px,24vw,104px);height:clamp(78px,24vw,104px);font-size:clamp(34px,10vw,46px)}
#gxCall .gx-voice .gx-b span{font-size:clamp(16px,4.6vw,21px)}
#gxCall .gx-voice .gx-b button.sm{width:clamp(70px,21vw,88px);height:clamp(70px,21vw,88px);font-size:clamp(30px,8.6vw,38px)}
#gxCall .gx-voice .gx-b .ctl{box-shadow:0 0 0 1px rgba(255,255,255,.15) inset}
#gxCall .gx-home{position:absolute;bottom:calc(14px + env(safe-area-inset-bottom));left:50%;width:36%;height:5px;border-radius:3px;background:#fff;transform:translateX(-50%);opacity:.9}

/* ===== APPEL VIDÉO ===== */
#gxCall .gx-video{background:#05060c}
#gxCall .gx-vbg{position:absolute;inset:0;background-size:cover;background-position:center;filter:blur(2px) saturate(1.05);transform:scale(1.06)}
#gxCall .gx-vbg::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,12,28,.55),rgba(8,12,28,.25) 40%,rgba(5,8,20,.85))}
#gxCall.s-live .gx-vbg{display:none}
#gxCall .gx-grid{position:absolute;inset:0;display:none;background:#05060c}
#gxCall.s-live .gx-grid{display:grid}
#gxCall .gx-grid[data-n="1"]{grid-template:1fr/1fr}
#gxCall .gx-grid[data-n="2"]{grid-template:1fr 1fr/1fr}
#gxCall .gx-grid[data-n="3"],#gxCall .gx-grid[data-n="4"]{grid-template:1fr 1fr/1fr 1fr}
#gxCall .gx-grid[data-n="5"],#gxCall .gx-grid[data-n="6"]{grid-template:1fr 1fr 1fr/1fr 1fr}
#gxCall .gx-grid:not([data-n="1"]):not([data-n="2"]):not([data-n="3"]):not([data-n="4"]):not([data-n="5"]):not([data-n="6"]){grid-template:repeat(4,1fr)/1fr 1fr 1fr}
#gxCall .gx-grid:not([data-n="1"]){box-sizing:border-box;padding-bottom:calc(120px + env(safe-area-inset-bottom))}
#gxCall .gx-tile{position:relative;overflow:hidden;background:#0b1020;border:1px solid rgba(0,0,0,.4)}
#gxCall .gx-tile video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#gxCall .gx-tile span{position:absolute;left:10px;bottom:10px;font-size:13px;padding:4px 10px;border-radius:12px;background:rgba(0,0,0,.5)}
#gxCall .gx-grid[data-n="1"] .gx-tile span{display:none}
#gxCall .gx-vtop{position:absolute;top:calc(16px + env(safe-area-inset-top));left:14px;right:14px;display:flex;align-items:center;gap:12px;z-index:3}
#gxCall .gx-vlogo{display:flex;align-items:center;gap:8px;font-weight:800;letter-spacing:.06em;font-size:15px}
#gxCall .gx-mini{width:28px;height:28px;border-radius:8px;display:inline-grid;place-items:center;background:linear-gradient(135deg,#7a6bff,#2b6bff);box-shadow:0 2px 8px rgba(40,90,255,.5)}
#gxCall .gx-mini i{font-style:italic;font-weight:900;font-size:17px}
#gxCall .gx-clock{display:none;align-items:center;gap:8px;padding:8px 14px;border-radius:20px;background:rgba(20,22,32,.7);font-variant-numeric:tabular-nums;font-size:15px;backdrop-filter:blur(8px)}
#gxCall .gx-clock::before{content:"";width:8px;height:8px;border-radius:50%;background:#22c55e;box-shadow:0 0 8px #22c55e}
#gxCall.s-live .gx-clock{display:flex}
#gxCall .gx-vtop .gx-top-btn{display:none;margin-left:auto;width:48px;height:48px;border:0;border-radius:50%;background:rgba(40,44,56,.75);color:#fff;font-size:22px;place-items:center;backdrop-filter:blur(8px)}
#gxCall.s-live .gx-vtop .gx-top-btn{display:grid}
#gxCall .gx-vwho{position:absolute;left:0;right:0;top:calc(70px + env(safe-area-inset-top));text-align:center;z-index:2;padding:0 20px}
#gxCall .gx-vwho img{width:min(34vw,128px);aspect-ratio:1;border-radius:50%;object-fit:cover;border:3px solid rgba(255,255,255,.85);box-shadow:0 8px 30px rgba(0,0,0,.45)}
#gxCall .gx-vwho h1{margin:14px 0 4px;font-size:clamp(26px,7.6vw,36px);font-weight:700;text-shadow:0 2px 14px rgba(0,0,0,.5)}
#gxCall .gx-vwho p{margin:0;color:#dbe4ff;font-size:clamp(16px,4.6vw,20px)}
#gxCall.s-live .gx-vwho{display:none}
#gxCall .gx-video .gx-actions{position:absolute;left:0;right:0;bottom:calc(70px + env(safe-area-inset-bottom));display:flex;justify-content:space-evenly;z-index:3}
#gxCall.s-live .gx-video .gx-actions{display:none}
#gxCall .gx-video .gx-actions .gx-b button{width:clamp(70px,20vw,86px);height:clamp(70px,20vw,86px);font-size:clamp(30px,9vw,38px)}
#gxCall .gx-side{position:absolute;right:14px;top:30%;display:none;flex-direction:column;gap:16px;z-index:3}
#gxCall.s-live .gx-side{display:flex}
#gxCall .gx-side .gx-b{gap:5px}
#gxCall .gx-side .gx-b button{width:54px;height:54px;font-size:24px;background:rgba(40,44,56,.7);backdrop-filter:blur(8px)}
#gxCall .gx-side .gx-b span{font-size:12px;text-shadow:0 1px 4px #000}
#gxCall .gx-local{position:absolute;right:16px;bottom:calc(128px + env(safe-area-inset-bottom));width:min(30vw,128px);aspect-ratio:3/4;object-fit:cover;border-radius:14px;border:2px solid rgba(255,255,255,.85);background:#111;z-index:3;box-shadow:0 8px 24px rgba(0,0,0,.5);display:none}
#gxCall.has-local.v-video .gx-local{display:block}
#gxCall .gx-local.mirror{transform:scaleX(-1)}
#gxCall .gx-local.hidden{display:none!important}
#gxCall.s-live .gx-bar{display:flex}
#gxCall .gx-bar{display:none;position:absolute;left:12px;right:12px;bottom:calc(26px + env(safe-area-inset-bottom));padding:12px 10px;border-radius:38px;background:rgba(20,24,34,.82);backdrop-filter:blur(14px);justify-content:space-between;align-items:flex-start;z-index:4}
#gxCall .gx-bar .gx-b{gap:6px;min-width:0;flex:1}
#gxCall .gx-bar .gx-b button{width:56px;height:56px;font-size:24px}
#gxCall .gx-bar .gx-b span{font-size:11.5px;color:#c9d3e8}
#gxCall .gx-bar .gx-b .no{box-shadow:none}

/* feuilles et messages */
#gxCall .gx-sheet{position:absolute;inset:0;z-index:9;background:rgba(0,0,0,.5);display:none;align-items:flex-end}
#gxCall .gx-sheet.show{display:flex}
#gxCall .gx-sheet>div{width:100%;max-height:70%;overflow:auto;background:#101728;border-radius:22px 22px 0 0;padding:18px 16px calc(22px + env(safe-area-inset-bottom))}
#gxCall .gx-sheet h3{margin:0 0 10px;font-size:16px;color:#9fb4dd;font-weight:600}
#gxCall .gx-sheet button{display:flex;align-items:center;gap:12px;width:100%;padding:14px 12px;border:0;border-radius:12px;background:transparent;color:#fff;font-size:16px;text-align:left;cursor:pointer}
#gxCall .gx-sheet button:active{background:rgba(255,255,255,.08)}
#gxCall .gx-sheet button em{margin-left:auto;font-style:normal;color:#4fa3ff}
#gxCall .gx-sheet img{width:36px;height:36px;border-radius:50%;object-fit:cover}
#gxCall .gx-toast{position:absolute;left:50%;top:calc(110px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:10;background:rgba(15,20,35,.92);border:1px solid rgba(255,255,255,.12);padding:10px 16px;border-radius:14px;font-size:14px;display:none;max-width:86%;text-align:center}
#gxCall .gx-toast.show{display:block}
#gxCall .gx-audios{display:none}
</style>

<section class="gx-voice">
  <div class="gx-brand">GENESIX</div><div class="gx-line"></div>
  <div class="gx-mid">
    <div class="gx-ring">${LOGO}<div class="gx-wm">GENE<b>SIX</b></div><div class="gx-tag">LEADER · MUSIC · FAMILY</div></div>
    <div class="gx-who"><h1 class="gx-name"></h1><p class="gx-status"></p><div class="gx-pill"><i>${I.phone}</i><span class="gx-pilltext"></span></div></div>
  </div>
  <div class="gx-actions"></div><div class="gx-home"></div>
</section>

<section class="gx-video">
  <div class="gx-vbg"></div>
  <div class="gx-grid" data-n="0"></div>
  <div class="gx-vtop">
    <div class="gx-vlogo">${MINI_LOGO}<span>GENESIX</span></div>
    <div class="gx-clock"><span class="gx-time">00:00</span></div>
    <button class="gx-top-btn" data-act="self" title="Mon aperçu">${I.video}</button>
  </div>
  <div class="gx-vwho"><img alt=""><h1 class="gx-name"></h1><p class="gx-status"></p></div>
  <div class="gx-side"></div>
  <div class="gx-actions"></div>
  <div class="gx-bar"></div>
</section>

<video class="gx-local" autoplay muted playsinline></video>
<div class="gx-audios"></div>
<div class="gx-sheet"><div></div></div>
<div class="gx-toast"></div>`;
  document.body.appendChild(root);
  const q = (s) => root.querySelector(s), qa = (s) => [...root.querySelectorAll(s)];
  ui = { root, local: q(".gx-local"), audios: q(".gx-audios"), grid: q(".gx-grid"), sheet: q(".gx-sheet"), toastEl: q(".gx-toast"),
    names: qa(".gx-name"), statuses: qa(".gx-status"), pillText: q(".gx-pilltext"), clock: q(".gx-time"), vphoto: q(".gx-vwho img"), vbg: q(".gx-vbg"),
    voiceActions: q(".gx-voice .gx-actions"), videoActions: q(".gx-video .gx-actions"), bar: q(".gx-bar"), side: q(".gx-side") };
  ui.sheet.onclick = (e) => { if (e.target === ui.sheet) closeSheet(); };
  q('[data-act="self"]').onclick = toggleSelf;
  return ui;
}

function btn(cls, icon, label, action) {
  const w = document.createElement("div");
  w.className = "gx-b";
  const b = document.createElement("button");
  b.className = cls; b.innerHTML = icon; b.title = label;
  b.onclick = (e) => { e.stopPropagation(); action(b); };
  const s = document.createElement("span"); s.textContent = label;
  w.append(b, s);
  return w;
}

function toast(text) {
  if (!ui) return;
  ui.toastEl.textContent = text; ui.toastEl.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => ui.toastEl.classList.remove("show"), 2600);
}

function openSheet(title, items) {
  const box = ui.sheet.firstElementChild;
  box.replaceChildren();
  const h = document.createElement("h3"); h.textContent = title; box.appendChild(h);
  items.forEach((it) => {
    const b = document.createElement("button");
    if (it.photo) { const im = document.createElement("img"); im.src = it.photo; box.appendChild(b); b.appendChild(im); } else box.appendChild(b);
    const t = document.createElement("span"); t.textContent = it.label; b.appendChild(t);
    if (it.hint) { const em = document.createElement("em"); em.textContent = it.hint; b.appendChild(em); }
    b.onclick = () => { if (it.keepOpen !== true) closeSheet(); it.action && it.action(b); };
  });
  ui.sheet.classList.add("show");
}
function closeSheet() { if (ui) ui.sheet.classList.remove("show"); }

/* Affiche un écran. mode : voice | video ; state : in | out | live */
function screen(o) {
  const u = build();
  o.mode = o.mode === "video" ? "video" : "voice";
  call.person = o.person;
  u.names.forEach((n) => (n.textContent = o.person.name));
  u.vphoto.src = o.person.photo;
  u.vbg.style.backgroundImage = 'url("' + String(o.person.photo).replace(/"/g, "%22") + '")';
  u.pillText.innerHTML = o.pill || "Appel vocal <b>GENESIX</b>";
  setStatus(o.status || "");
  u.root.className = "show v-" + o.mode + " s-" + o.state + (o.group ? " group" : "") + (call && call.stream ? " has-local" : "");
}

function setStatus(text) { if (ui) ui.statuses.forEach((s) => (s.textContent = text)); }
function setState(state) {
  if (!ui) return;
  ui.root.className = ui.root.className.replace(/\bs-(in|out|live)\b/, "s-" + state);
}
function setActions(list) {
  const video = ui.root.classList.contains("v-video"), live = ui.root.classList.contains("s-live");
  [ui.voiceActions, ui.videoActions, ui.bar].forEach((c) => c.replaceChildren());
  const target = !video ? ui.voiceActions : live ? ui.bar : ui.videoActions;
  target.append(...list);
}

/* ---------- boutons selon l'état ---------- */
function incomingButtons(current, accept, decline, mode) {
  return [btn("no", I.hang, "Refuser", decline), btn("yes", mode === "video" ? I.video : I.phone, "Accepter", accept)];
}
function cancelButtons() { return [btn("no", I.hang, "Annuler", () => hangUp())]; }

function liveButtons(current) {
  const video = current.type === "video";
  const mute = btn("ctl sm" + (current.muted ? " off" : ""), I.mic, "Muet", (b) => toggleMic(b));
  const spk = btn("ctl sm" + (current.loud ? " on" : ""), I.speaker, "Haut-parleur", (b) => toggleSpeaker(b));
  const end = btn("no sm", I.hang, "Raccrocher", () => hangUp());
  if (!video) return [mute, spk, end];
  return [
    btn("ctl", I.more, "Plus", () => moreSheet()),
    spk, btn("ctl" + (current.camOff ? " off" : ""), I.video, "Caméra", (b) => toggleCam(b)), mute, end
  ];
}
function sideButtons() {
  ui.side.replaceChildren(
    btn("", I.add, "Ajouter", () => addPeople()),
    btn("", I.flip, "Inverser", () => flipCamera(call)),
    btn("", I.fx, "Effets", () => effectsSheet())
  );
}

/* ---------- commandes en cours d'appel ---------- */
function toggleMic(b) {
  if (!call || !call.stream) return;
  call.muted = !call.muted;
  call.stream.getAudioTracks().forEach((t) => (t.enabled = !call.muted));
  b.classList.toggle("off", call.muted); b.classList.toggle("on", false);
}
function toggleCam(b) {
  if (!call || !call.camTrack) return;
  call.camOff = !call.camOff;
  call.camTrack.enabled = !call.camOff;
  b.classList.toggle("off", call.camOff);
}
function toggleSpeaker(b) {
  if (!call) return;
  /* Un navigateur ne peut pas basculer écouteur / haut-parleur : on règle le volume. */
  call.loud = !call.loud;
  applyVolume(call);
  b.classList.toggle("on", call.loud);
  toast(call.loud ? "Haut-parleur : volume maximum" : "Volume réduit");
}
function applyVolume(current) {
  const v = current.loud ? 1 : 0.35;
  current.peers.forEach((p) => { if (p.audio) p.audio.volume = v; if (p.tile) p.tile.video.volume = v; });
}
function toggleSelf() {
  ui.local.classList.toggle("hidden");
  toast(ui.local.classList.contains("hidden") ? "Aperçu masqué" : "Aperçu affiché");
}
function moreSheet() {
  openSheet("Plus", [
    { label: ui.local.classList.contains("hidden") ? "Afficher mon aperçu" : "Masquer mon aperçu", action: toggleSelf },
    { label: "Plein écran", action: () => { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen || (() => toast("Plein écran non disponible"))).call(el); } },
    { label: "Ajouter un participant", action: () => addPeople() }
  ]);
}

const FILTERS = [["Aucun", "none"], ["Noir et blanc", "grayscale(1)"], ["Chaud", "sepia(.45) saturate(1.35)"], ["Froid", "hue-rotate(185deg) saturate(1.1)"], ["Doux", "blur(1.6px) brightness(1.08)"], ["Contraste", "contrast(1.35) saturate(1.25)"]];
function effectsSheet() {
  if (!call || call.type !== "video") return;
  openSheet("Effets", FILTERS.map(([label, f]) => ({
    label, hint: (call.filter || "none") === f ? "✓" : "", action: () => { call.filter = f; applyEffect(call).catch(() => toast("Effet impossible")); }
  })));
}

/* ---------- caméra : inversion et effets ---------- */
function stopEffect(current) {
  if (!current.fx) return;
  clearInterval(current.fx.timer); current.fx.track.stop(); current.fx.video.srcObject = null; current.fx = null;
}
function setOutgoingVideo(current, track) {
  current.outVideo = track;
  current.peers.forEach((p) => { const s = p.pc.getSenders().find((x) => x.track && x.track.kind === "video"); if (s) s.replaceTrack(track).catch(() => {}); });
  if (ui) { ui.local.srcObject = new MediaStream([track]); ui.local.classList.toggle("mirror", current.facing !== "environment"); }
}
async function applyEffect(current) {
  stopEffect(current);
  let out = current.camTrack, filter = current.filter || "none";
  if (filter !== "none") {
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
    if (!("filter" in ctx)) { toast("Effets non pris en charge sur cet appareil"); current.filter = "none"; }
    else {
      const v = document.createElement("video");
      v.muted = true; v.playsInline = true; v.srcObject = new MediaStream([current.camTrack]);
      await v.play().catch(() => {});
      const s = current.camTrack.getSettings();
      canvas.width = s.width || 640; canvas.height = s.height || 480;
      const timer = setInterval(() => { ctx.filter = filter; ctx.drawImage(v, 0, 0, canvas.width, canvas.height); }, 40);
      const track = canvas.captureStream(25).getVideoTracks()[0];
      current.fx = { timer, track, video: v }; out = track;
    }
  }
  setOutgoingVideo(current, out);
}
async function flipCamera(current) {
  if (!current || current.type !== "video" || !current.camTrack) return;
  const next = current.facing === "environment" ? "user" : "environment";
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: next } } });
    if (call !== current) return s.getTracks().forEach((t) => t.stop());
    const t = s.getVideoTracks()[0], old = current.camTrack;
    t.enabled = old.enabled; current.camTrack = t; current.facing = next; old.stop();
    await applyEffect(current);
  } catch (e) { toast("Impossible d'inverser la caméra"); }
}

/* ---------- sonnerie ---------- */
let audioCtx = null, ringLoop = null;
function unlockAudio() {
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) {}
}
/* Le navigateur n'autorise le son qu'après un premier toucher sur la page. */
document.addEventListener("pointerdown", unlockAudio);
function beep() {
  if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([500, 200, 500]);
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
function stopRing() { clearInterval(ringLoop); ringLoop = null; if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(0); }

/* Notification système quand l'onglet est en arrière-plan. */
let ringNote = null;
function notifyIncoming(name, text) {
  try {
    if (!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
    ringNote = new Notification(name, { body: text, tag: "gx-call", icon: "icon-192.png", requireInteraction: true });
    ringNote.onclick = () => { window.focus(); ringNote && ringNote.close(); };
  } catch (e) {}
}
function clearNote() { try { ringNote && ringNote.close(); } catch (e) {} ringNote = null; }

/* ---------- outils ---------- */
function avatar(name) { return "https://ui-avatars.com/api/?name=" + encodeURIComponent(name) + "&background=087bff&color=fff&size=256"; }

async function personOf(uid) {
  let p = {};
  try { p = (await get(ref(db, "users/" + uid))).val() || {}; } catch (e) {}
  const name = p.displayName || [p.prenom, p.nom].filter(Boolean).join(" ") || "Membre GENESIX";
  return { name, photo: p.photoURL || p.photo || avatar(name) };
}

async function getMedia(type, facing) {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: type === "video" ? { facingMode: facing || "user" } : false
  });
}

/* Branche le micro / la caméra obtenus sur l'appel en cours. */
function useStream(current, stream) {
  current.stream = stream;
  current.camTrack = stream.getVideoTracks()[0] || null;
  current.facing = "user";
  if (current.camTrack) { ui.local.srcObject = new MediaStream([current.camTrack]); ui.local.classList.add("mirror"); ui.local.classList.remove("hidden"); }
  ui.root.classList.add("has-local");
}

/* ---------- liaison WebRTC (une par personne en face) ---------- */
function peerFor(current, uid, sendIce) {
  let p = current.peers.get(uid);
  if (p) return p;
  const pc = new RTCPeerConnection({ iceServers: ICE });
  p = { uid, pc, pending: [], tile: null, audio: null, name: "" };
  current.peers.set(uid, p);
  current.stream.getTracks().forEach((t) => pc.addTrack(t.kind === "video" && current.outVideo ? current.outVideo : t, current.stream));
  pc.ontrack = (e) => attachRemote(current, p, e.streams[0]);
  pc.onicecandidate = (e) => { if (e.candidate) sendIce(e.candidate.toJSON()); };
  pc.onconnectionstatechange = () => {
    if (call !== current || current.peers.get(uid) !== p) return;
    if (pc.connectionState === "connected") markLive(current);
    if (pc.connectionState === "failed") {
      if (current.kind === "group") { closePeer(current, uid); toast("Connexion perdue avec un participant"); }
      else { setStatus("Connexion impossible sur ce réseau"); setTimeout(() => { if (call === current) hangUp(); }, 2500); }
    }
  };
  personOf(uid).then((per) => { p.name = per.name; if (p.tile) p.tile.label.textContent = per.name; });
  updatePill(current);
  return p;
}

function attachRemote(current, p, stream) {
  if (current.type === "video") {
    if (!p.tile) {
      const el = document.createElement("div"), v = document.createElement("video"), l = document.createElement("span");
      el.className = "gx-tile"; v.autoplay = true; v.playsInline = true; l.textContent = p.name;
      el.append(v, l); ui.grid.appendChild(el);
      p.tile = { el, video: v, label: l };
      ui.grid.dataset.n = ui.grid.children.length;
    }
    p.tile.video.srcObject = stream; p.tile.video.volume = current.loud ? 1 : 0.35; p.tile.video.play().catch(() => {});
  } else {
    if (!p.audio) { p.audio = document.createElement("audio"); p.audio.autoplay = true; ui.audios.appendChild(p.audio); }
    p.audio.srcObject = stream; p.audio.volume = current.loud ? 1 : 0.35; p.audio.play().catch(() => {});
  }
}

function closePeer(current, uid) {
  const p = current.peers.get(uid);
  if (!p) return;
  current.peers.delete(uid);
  try { p.pc.close(); } catch (e) {}
  if (p.tile) { p.tile.el.remove(); ui.grid.dataset.n = ui.grid.children.length; }
  if (p.audio) { p.audio.srcObject = null; p.audio.remove(); }
  updatePill(current);
}

function addCandidate(p, c) {
  if (!c) return;
  if (!p.pc.remoteDescription) p.pending.push(c);
  else p.pc.addIceCandidate(c).catch(() => {});
}
async function setRemote(p, description) {
  await p.pc.setRemoteDescription(description);
  p.pending.splice(0).forEach((c) => p.pc.addIceCandidate(c).catch(() => {}));
}

/* ---------- appel décroché : compteur et boutons ---------- */
function fmt(ms) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = String(Math.floor(s / 60) % 60).padStart(2, "0"), x = String(s % 60).padStart(2, "0");
  return (h ? h + ":" : "") + m + ":" + x;
}
function markLive(current) {
  if (current.live || call !== current) return;
  current.live = true; current.liveAt = Date.now();
  stopRing(); clearTimeout(current.timer);
  setState("live"); sideButtons();
  setActions(liveButtons(current));
  const tick = () => { const t = fmt(Date.now() - current.liveAt); ui.clock.textContent = t; setStatus(t); };
  tick(); current.tick = setInterval(tick, 1000);
  updatePill(current);
}
function updatePill(current) {
  if (!ui || call !== current || current.kind !== "group") return;
  const n = current.peers.size + 1;
  ui.pillText.innerHTML = "Appel de groupe <b>GENESIX</b> · " + n + " participant" + (n > 1 ? "s" : "");
}

/* Ferme l'écran et libère le micro et la caméra (sans écrire dans la base). */
function close(message) {
  const current = call;
  call = null;
  stopRing(); clearNote(); closeSheet();
  if (!current) return;
  clearTimeout(current.timer); clearInterval(current.tick);
  current.stops.forEach((stop) => { try { stop(); } catch (e) {} });
  [...current.peers.keys()].forEach((uid) => closePeer(current, uid));
  stopEffect(current);
  if (current.stream) current.stream.getTracks().forEach((t) => t.stop());
  if (current.camTrack) current.camTrack.stop();
  if (ui) {
    ui.local.srcObject = null; ui.grid.replaceChildren(); ui.grid.dataset.n = 0;
    if (message) {
      setStatus(message); [ui.voiceActions, ui.videoActions, ui.bar, ui.side].forEach((c) => c.replaceChildren());
      ui.root.classList.remove("s-live"); ui.root.classList.add("s-out");
      setTimeout(() => { if (!call) ui.root.className = ""; }, 2000);
    } else ui.root.className = "";
  }
}

export async function hangUp(message) {
  const current = call;
  if (!current) return;
  if (current.kind === "group") return leaveGroup(current, message);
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

/* =========================================================================
   APPEL PRIVÉ — sortant
   ========================================================================= */
export async function startCall(other, type = "audio") {
  if (call || !me || !other || other === me) return;
  const current = call = { kind: "p2p", other, type, outgoing: true, stops: [], peers: new Map(), loud: true };
  try {
    const blocked = (await get(ref(db, "users/" + other + "/blockedUsers/" + me))).exists() ||
      (await get(ref(db, "users/" + me + "/blockedUsers/" + other))).exists();
    if (blocked) { call = null; alert("Impossible d'appeler ce contact."); return; }
    const person = await personOf(other);
    build();
    screen({ mode: type, state: "out", person, status: "Appel...", pill: "Appel " + (type === "video" ? "vidéo" : "vocal") + " <b>GENESIX</b>" });
    setActions(cancelButtons());
    const stream = await getMedia(type);
    if (call !== current) return stream.getTracks().forEach((t) => t.stop());
    useStream(current, stream);
    ringback();
    /* En ligne : « Appel en cours » ; hors ligne : « Appel ». */
    current.stops.push(watchPresence(other, (online) => {
      if (call === current && !current.answered) setStatus(online ? "Appel en cours..." : "Appel...");
    }));

    current.id = push(ref(db, "calls")).key;
    const path = "calls/" + current.id;
    const now = Date.now();
    await set(ref(db, path), { from: me, to: other, type, status: "ringing", createdAt: now });
    current.created = true;
    const p = peerFor(current, other, (c) => push(ref(db, path + "/candidatesCaller"), c).catch(() => {}));
    current.stops.push(onChildAdded(ref(db, path + "/candidatesCallee"), (s) => addCandidate(p, s.val())));
    const offer = await p.pc.createOffer();
    await p.pc.setLocalDescription(offer);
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
      setStatus("Connexion...");
      await setRemote(p, s.val());
    }));
    current.timer = setTimeout(() => hangUp("Pas de réponse — appel manqué"), RING_MS);
  } catch (e) {
    console.error("Appel :", e);
    if (call === current) { close(); alert(mediaError(e)); }
  }
}

function mediaError(e) {
  if (e && (e.name === "NotAllowedError" || e.name === "PermissionDeniedError")) return "Autorisez le micro (et la caméra) pour passer un appel.";
  if (e && e.name === "NotFoundError") return "Aucun micro ou caméra trouvé sur cet appareil.";
  return "Appel impossible : " + ((e && (e.code || e.message)) || "erreur");
}

/* =========================================================================
   APPEL PRIVÉ — entrant
   ========================================================================= */
async function incoming(info) {
  if (!info || !info.callId) return;
  if (info.group) return incomingGroup(info);
  if (call || Date.now() - info.at > RING_MS) return;
  const path = "calls/" + info.callId;
  const current = call = { kind: "p2p", id: info.callId, other: info.from, outgoing: false, created: true, stops: [], peers: new Map(), loud: true };
  let data;
  try { data = (await get(ref(db, path))).val(); } catch (e) {}
  if (call !== current) return;
  if (!data || data.status !== "ringing" || !data.offer) { call = null; return; }
  current.type = data.type;
  const person = await personOf(info.from);
  if (call !== current) return;

  const decline = async () => {
    close();
    try { await update(ref(db, path), { status: "declined" }); await remove(ref(db, "incomingCalls/" + me)); } catch (e) {}
  };
  const accept = async () => {
    stopRing(); clearNote();
    clearTimeout(current.timer);
    setActions([]);
    setStatus("Connexion...");
    try {
      const stream = await getMedia(data.type);
      if (call !== current) return stream.getTracks().forEach((t) => t.stop());
      current.answered = true;
      useStream(current, stream);
      const p = peerFor(current, info.from, (c) => push(ref(db, path + "/candidatesCallee"), c).catch(() => {}));
      current.stops.push(onChildAdded(ref(db, path + "/candidatesCaller"), (s) => addCandidate(p, s.val())));
      await setRemote(p, data.offer);
      const answer = await p.pc.createAnswer();
      await p.pc.setLocalDescription(answer);
      await update(ref(db, path), { status: "accepted", answer: { type: answer.type, sdp: answer.sdp } });
      await update(ref(db, "userCalls/" + me + "/" + current.id), { status: "incoming" });
      await remove(ref(db, "incomingCalls/" + me));
      /* L'écran passe en « en appel » dès que la liaison est établie (markLive) ; en attendant : « Connexion... ». */
      setState("out"); setActions([btn("no", I.hang, "Raccrocher", () => hangUp())]);
    } catch (e) {
      console.error("Réponse :", e);
      alert(mediaError(e));
      hangUp();
    }
  };

  const label = data.type === "video" ? "Appel vidéo entrant..." : "Appel vocal entrant...";
  build();
  screen({ mode: data.type, state: "in", person, status: label, pill: "Appel " + (data.type === "video" ? "vidéo" : "vocal") + " <b>GENESIX</b>" });
  setActions(incomingButtons(current, accept, decline, data.type));
  ring(); notifyIncoming(person.name, label.replace("...", ""));
  current.stops.push(onValue(ref(db, path + "/status"), (s) => {
    if (call === current && s.val() === "ended") close(current.answered ? "Appel terminé" : "Appel manqué");
  }));
  current.timer = setTimeout(() => { if (call === current && !current.answered) close("Appel manqué"); }, RING_MS);
}

/* =========================================================================
   APPEL DE GROUPE (maillage : chaque participant est relié à chacun des autres)
   groupCalls/<id>            : groupId, groupName, from, type, status, members, participants
   groupCalls/<id>/signals/<uid> : messages de signalisation adressés à <uid>
   groupActiveCalls/<groupId> : l'appel en cours du groupe (bandeau « Rejoindre »)
   ========================================================================= */
function signal(current, to, kind, data) {
  return push(ref(db, "groupCalls/" + current.id + "/signals/" + to), { from: me, kind, data, at: Date.now() }).catch(() => {});
}

async function groupInfo(groupId) {
  let g = {};
  try { g = (await get(ref(db, "groups/" + groupId))).val() || {}; } catch (e) {}
  const name = g.name || "Groupe GENESIX";
  return { g, person: { name, photo: g.photo || avatar(name) } };
}

async function enterGroup(current) {
  const base = "groupCalls/" + current.id;
  current.at = Date.now();
  /* On écoute les signaux AVANT de s'annoncer, pour ne rater aucune offre. */
  current.stops.push(onChildAdded(ref(db, base + "/signals/" + me), (s) => handleSignal(current, s)));
  current.stops.push(onValue(ref(db, base + "/participants"), (s) => syncParticipants(current, s.val() || {})));
  current.stops.push(onValue(ref(db, base + "/status"), (s) => { if (call === current && s.val() === "ended") hangUp("Appel terminé"); }));
  try { onDisconnect(ref(db, base + "/participants/" + me)).remove(); } catch (e) {}
  current.joined = true;
  await set(ref(db, base + "/participants/" + me), { at: current.at });
}

function syncParticipants(current, parts) {
  if (call !== current || !current.joined) return;
  current.parts = parts;
  const mine = (parts[me] && parts[me].at) || current.at;
  /* Le dernier arrivé appelle ceux qui étaient déjà là. */
  Object.entries(parts).forEach(([uid, v]) => {
    if (uid === me || current.peers.has(uid)) return;
    const earlier = v.at < mine || (v.at === mine && uid < me);
    if (earlier) offerTo(current, uid);
  });
  [...current.peers.keys()].forEach((uid) => { if (!parts[uid]) closePeer(current, uid); });
  if (current.hadPeer && !Object.keys(parts).some((u) => u !== me)) hangUp("Appel terminé");
}

async function offerTo(current, uid) {
  const p = peerFor(current, uid, (c) => signal(current, uid, "ice", c));
  current.hadPeer = true;
  try {
    const offer = await p.pc.createOffer();
    await p.pc.setLocalDescription(offer);
    signal(current, uid, "offer", { type: offer.type, sdp: offer.sdp });
  } catch (e) { console.warn("Offre :", e); }
}

async function handleSignal(current, snap) {
  const m = snap.val();
  remove(snap.ref).catch(() => {});
  if (!m || call !== current) return;
  let p = current.peers.get(m.from);
  try {
    if (m.kind === "offer") {
      if (p) closePeer(current, m.from);
      p = peerFor(current, m.from, (c) => signal(current, m.from, "ice", c));
      current.hadPeer = true;
      await setRemote(p, m.data);
      const answer = await p.pc.createAnswer();
      await p.pc.setLocalDescription(answer);
      signal(current, m.from, "answer", { type: answer.type, sdp: answer.sdp });
    } else if (m.kind === "answer" && p) await setRemote(p, m.data);
    else if (m.kind === "ice" && p) addCandidate(p, m.data);
  } catch (e) { console.warn("Signal :", e); }
}

export async function startGroupCall(groupId, type = "audio") {
  if (call || !me || !groupId) return;
  const current = call = { kind: "group", groupId, type, outgoing: true, stops: [], peers: new Map(), loud: true };
  try {
    const { g, person } = await groupInfo(groupId);
    const others = Object.keys(g.members || {}).filter((u) => u !== me);
    if (!g.members || !g.members[me]) { call = null; alert("Vous ne faites pas partie de ce groupe."); return; }
    if (!others.length) { call = null; alert("Il n'y a personne d'autre à appeler dans ce groupe."); return; }
    current.members = Object.fromEntries(Object.keys(g.members).map((u) => [u, true]));
    current.groupName = person.name;
    build();
    screen({ mode: type, state: "out", person, group: true, status: "Appel du groupe...", pill: "Appel de groupe <b>GENESIX</b>" });
    setActions(cancelButtons());
    const stream = await getMedia(type);
    if (call !== current) return stream.getTracks().forEach((t) => t.stop());
    useStream(current, stream);
    ringback();

    current.id = push(ref(db, "groupCalls")).key;
    const now = Date.now();
    await set(ref(db, "groupCalls/" + current.id), { groupId, groupName: person.name, from: me, type, status: "active", createdAt: now, members: current.members });
    await set(ref(db, "groupActiveCalls/" + groupId), { callId: current.id, type, from: me, createdAt: now });
    await set(ref(db, "userCalls/" + me + "/" + current.id), { otherUid: me, type, status: "outgoing", createdAt: now, group: true, groupId, groupName: person.name });
    await enterGroup(current);
    await Promise.all(others.map((u) => ringMember(current, u)));
    current.timer = setTimeout(() => { if (call === current && !current.hadPeer) hangUp("Personne n'a répondu"); }, GROUP_RING_MS);
  } catch (e) {
    console.error("Appel de groupe :", e);
    if (call === current) { close(); alert(mediaError(e)); }
  }
}

/* Fait sonner un membre (au lancement, ou via « Ajouter »). */
async function ringMember(current, uid) {
  const now = Date.now();
  try { await set(ref(db, "userCalls/" + uid + "/" + current.id), { otherUid: me, type: current.type, status: "missed", createdAt: now, group: true, groupId: current.groupId, groupName: current.groupName }); } catch (e) {}
  try { await set(ref(db, "incomingCalls/" + uid), { callId: current.id, from: me, at: now, group: true, groupId: current.groupId, groupName: current.groupName, type: current.type }); } catch (e) {}
}

async function addPeople() {
  if (!call) return;
  if (call.kind !== "group") return toast("Ajouter quelqu'un : disponible dans les appels de groupe");
  const current = call, inCall = new Set([me, ...Object.keys(current.parts || {})]);
  const missing = Object.keys(current.members || {}).filter((u) => !inCall.has(u));
  if (!missing.length) return toast("Tous les membres sont déjà dans l'appel");
  const people = await Promise.all(missing.map(async (u) => ({ u, ...(await personOf(u)) })));
  openSheet("Ajouter à l'appel", people.map((x) => ({
    label: x.name, photo: x.photo, hint: "Appeler",
    action: () => { ringMember(current, x.u); toast(x.name + " va recevoir l'appel"); }
  })));
}

/* Appel de groupe entrant */
async function incomingGroup(info) {
  if (call || Date.now() - info.at > GROUP_RING_MS + 15000) return;
  let data;
  try { data = (await get(ref(db, "groupCalls/" + info.callId))).val(); } catch (e) {}
  if (!data || data.status !== "active" || !data.participants || call) { remove(ref(db, "incomingCalls/" + me)).catch(() => {}); return; }
  const current = call = { kind: "group", id: info.callId, groupId: data.groupId, groupName: data.groupName, type: data.type, other: info.from, outgoing: false, stops: [], peers: new Map(), loud: true, members: data.members };
  const [{ person }, caller] = await Promise.all([groupInfo(data.groupId), personOf(info.from)]);
  if (call !== current) return;
  const label = (data.type === "video" ? "Appel vidéo" : "Appel vocal") + " de groupe entrant...";
  build();
  screen({ mode: data.type, state: "in", person, group: true, status: label, pill: caller.name + " <b>appelle le groupe</b>" });

  const decline = () => { close(); remove(ref(db, "incomingCalls/" + me)).catch(() => {}); };
  const accept = () => acceptGroup(current);
  setActions(incomingButtons(current, accept, decline, data.type));
  ring(); notifyIncoming(person.name, caller.name + " lance un appel de groupe");
  current.stops.push(onValue(ref(db, "groupCalls/" + info.callId), (s) => {
    const v = s.val();
    if (call === current && !current.joined && (!v || v.status !== "active" || !v.participants)) { remove(ref(db, "incomingCalls/" + me)).catch(() => {}); close("Appel manqué"); }
  }));
  current.timer = setTimeout(() => { if (call === current && !current.joined) { remove(ref(db, "incomingCalls/" + me)).catch(() => {}); close("Appel manqué"); } }, GROUP_RING_MS);
}

async function acceptGroup(current) {
  stopRing(); clearNote(); clearTimeout(current.timer);
  setActions([]); setStatus("Connexion...");
  try {
    const stream = await getMedia(current.type);
    if (call !== current) return stream.getTracks().forEach((t) => t.stop());
    useStream(current, stream);
    await enterGroup(current);
    await update(ref(db, "userCalls/" + me + "/" + current.id), { status: "incoming" }).catch(() => {});
    remove(ref(db, "incomingCalls/" + me)).catch(() => {});
    setState("out"); setActions([btn("no", I.hang, "Raccrocher", () => hangUp())]);
    /* Si personne d'autre n'est joignable, on ne reste pas bloqué sur « Connexion... ». */
    current.timer = setTimeout(() => { if (call === current && !current.live) hangUp("Connexion impossible"); }, 30000);
  } catch (e) {
    console.error("Rejoindre :", e);
    alert(mediaError(e));
    hangUp();
  }
}

/* Rejoindre un appel de groupe déjà en cours (bandeau dans la conversation). */
export async function joinGroupCall(callId) {
  if (call || !me || !callId) return;
  let data;
  try { data = (await get(ref(db, "groupCalls/" + callId))).val(); } catch (e) {}
  if (!data || data.status !== "active" || !data.participants) return alert("Cet appel est terminé.");
  const current = call = { kind: "group", id: callId, groupId: data.groupId, groupName: data.groupName, type: data.type, outgoing: false, stops: [], peers: new Map(), loud: true, members: data.members };
  const { person } = await groupInfo(data.groupId);
  if (call !== current) return;
  build();
  screen({ mode: data.type, state: "out", person, group: true, status: "Connexion...", pill: "Appel de groupe <b>GENESIX</b>" });
  setActions([]);
  acceptGroup(current);
}

async function leaveGroup(current, message) {
  const base = "groupCalls/" + current.id;
  const rang = current.id && current.outgoing && !current.hadPeer;
  const others = Object.keys(current.members || {}).filter((u) => u !== me);
  close(message);
  if (!current.id) return;
  if (current.joined) {
    try { await remove(ref(db, base + "/participants/" + me)); } catch (e) {}
    try { await remove(ref(db, base + "/signals/" + me)); } catch (e) {}
    try { onDisconnect(ref(db, base + "/participants/" + me)).cancel(); } catch (e) {}
    try {
      const left = (await get(ref(db, base + "/participants"))).val();
      if (!left) {
        await update(ref(db, base), { status: "ended" });
        const act = (await get(ref(db, "groupActiveCalls/" + current.groupId))).val();
        if (act && act.callId === current.id) await remove(ref(db, "groupActiveCalls/" + current.groupId));
      }
    } catch (e) {}
  }
  /* Personne n'a décroché : on arrête de faire sonner les autres. */
  if (rang) others.forEach((u) => remove(ref(db, "incomingCalls/" + u)).catch(() => {}));
}

/* Bandeau « appel en cours » pour une conversation de groupe. */
export function watchGroupCall(groupId, callback) {
  let stopParts = null;
  const stopActive = onValue(ref(db, "groupActiveCalls/" + groupId), (s) => {
    if (stopParts) { stopParts(); stopParts = null; }
    const a = s.val();
    if (!a) return callback(null);
    stopParts = onValue(ref(db, "groupCalls/" + a.callId + "/participants"), (ps) => {
      const count = Object.keys(ps.val() || {}).length;
      callback(count ? { ...a, count } : null);
    }, () => callback(null));
  }, () => callback(null));
  return () => { stopActive(); if (stopParts) stopParts(); };
}
export function inCall(callId) { return !!call && call.id === callId; }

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
  /* Pour que la notification d'appel puisse s'afficher quand l'onglet est caché. */
  try { if ("Notification" in window && Notification.permission === "default") document.addEventListener("pointerdown", () => Notification.requestPermission().catch(() => {}), { once: true }); } catch (e) {}
});

window.addEventListener("pagehide", () => { if (call && (call.outgoing || call.answered || call.joined)) hangUp(); });
window.GenesixCalls = { startCall, startGroupCall, joinGroupCall, watchGroupCall, hangUp };
