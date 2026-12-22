/* ==========================================================================
   GENESIX — ICÔNES (vraies icônes SVG, style Feather)
   Remplace les pictogrammes texte (⚙ ◐ ⌕ ‹ ➜ ＋ ✉ ☎ ♧ ◎ ▣ ◉) par de vraies
   icônes SVG. Les emojis (💬 📸 🔒 …) du contenu sont conservés.
   Usage : <script src="./assets/js/icons.js" defer></script>
           window.GxIcon("send", 20) → chaîne SVG pour vos propres pages
   ========================================================================== */
(function () {
  "use strict";

  var P = {
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    message: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    status: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3.2"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    back: '<polyline points="15 18 9 12 15 6"/>',
    arrow: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    mail: '<path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><polyline points="22,6 12,13 2,6"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    video: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/>',
    contrast: '<circle cx="12" cy="12" r="10"/><path d="M12 2v20a10 10 0 0 0 0-20z" fill="currentColor"/>',
    send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'
  };

  /* pictogramme texte → icône */
  var GLYPHS = {
    "⚙": "settings", "◐": "contrast", "⌕": "search", "‹": "back",
    "➜": "arrow", "＋": "plus", "✉": "mail", "☎": "phone",
    "♧": "users", "◎": "user", "▣": "video", "◉": "status"
  };

  /* barre de navigation : icône selon la page visée */
  var NAV = {
    "discussions.html": "message", "statut.html": "status", "appels.html": "phone",
    "contacts.html": "users", "profil.html": "user"
  };

  function svg(name, size) {
    var body = P[name];
    if (!body) return "";
    var s = size ? (typeof size === "number" ? size + "px" : size) : "1.15em";
    return '<svg class="gx-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' + s +
      '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true" focusable="false" style="vertical-align:-.18em;flex:none">' + body + "</svg>";
  }
  window.GxIcon = svg;

  var GLYPH_RE = new RegExp("[" + Object.keys(GLYPHS).join("") + "]");
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1, SVG: 1, TITLE: 1 };

  function wrap(html) {
    var s = document.createElement("span");
    s.className = "gx-ic";
    s.style.cssText = "display:inline-flex;align-items:center;justify-content:center";
    s.innerHTML = html;
    return s;
  }

  function fixNav(root) {
    root.querySelectorAll(".nav-item").forEach(function (a) {
      if (a.dataset.gxDone) return;
      var b = a.querySelector("b");
      var href = (a.getAttribute("href") || "").split("?")[0].split("/").pop();
      var icon = NAV[href];
      if (!b || !icon) return;
      b.innerHTML = svg(icon, 24);
      b.style.display = "inline-flex";
      a.dataset.gxDone = "1";
    });
  }

  function fixSpecial(root) {
    root.querySelectorAll(".password-toggle").forEach(function (b) {
      if (b.dataset.gxDone) return;
      b.innerHTML = svg("eye", 20);
      b.dataset.gxDone = "1";
    });
  }

  function swapText(node) {
    var text = node.nodeValue;
    if (!GLYPH_RE.test(text)) return;
    var frag = document.createDocumentFragment();
    var buf = "";
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (GLYPHS[ch]) {
        if (buf) { frag.appendChild(document.createTextNode(buf)); buf = ""; }
        frag.appendChild(wrap(svg(GLYPHS[ch])));
        if (text.charAt(i + 1) === "\uFE0F") i++;   // ignore le sélecteur d'emoji (⚙️)
      } else {
        buf += ch;
      }
    }
    if (buf) frag.appendChild(document.createTextNode(buf));
    node.parentNode.replaceChild(frag, node);
  }

  function walk(root) {
    if (!root || root.nodeType !== 1) return;
    if (SKIP[root.tagName.toUpperCase()] || root.classList.contains("gx-ic")) return;
    fixNav(root);
    fixSpecial(root);
    var list = [];
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (!p || SKIP[p.nodeName.toUpperCase()] || (p.classList && p.classList.contains("gx-ic"))) {
          return NodeFilter.FILTER_REJECT;
        }
        return GLYPH_RE.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    while (tw.nextNode()) list.push(tw.currentNode);
    list.forEach(swapText);
  }

  function start() {
    walk(document.body);
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        m.addedNodes.forEach(function (n) {
          if (n.nodeType === 1) walk(n);
          else if (n.nodeType === 3 && n.parentNode && n.parentNode.nodeType === 1) walk(n.parentNode);
        });
      });
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
