/* WordChoice — client logic.

   Two checks:
   1. AI check  — POST /api/check (local Flask proxy, key in env) or, if a key is stored in this browser,
                  a direct call to the provider's /chat/completions.
   2. Rule check — the 12 hand-written patterns in data.js, always available, no network.

   Storage: POST /api/sentences when the local server runs, otherwise localStorage. */

const $ = (sel) => document.querySelector(sel);
const KEY_PAIRS = "wc_saved_pairs";
const KEY_AI = "wc_ai";
const KEY_DRAFT_CHECK = "wc_draft_check";
const KEY_DRAFT_TR = "wc_draft_translate";
const MAX_PAIRS = 40;

const state = {
  flags: [],
  active: -1,
  mode: "static",       // "local" once /api/sentences answers
  aiMode: "off",        // "proxy" | "key" | "off"
  busy: false,
};

/* ---------------------------------------------------------------- storage */

function readLocal() {
  try { return JSON.parse(localStorage.getItem(KEY_PAIRS) || "[]"); } catch (e) { return []; }
}
function writeLocal(pairs) {
  localStorage.setItem(KEY_PAIRS, JSON.stringify(pairs.slice(0, MAX_PAIRS)));
}

function readAI() {
  try { return JSON.parse(localStorage.getItem(KEY_AI) || "null"); } catch (e) { return null; }
}
function writeAI(cfg) {
  if (cfg) localStorage.setItem(KEY_AI, JSON.stringify(cfg));
  else localStorage.removeItem(KEY_AI);
}

async function apiGet() {
  const res = await fetch("/api/sentences", { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("bad status");
  return res.json();
}

async function apiPost(pair) {
  const res = await fetch("/api/sentences", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: pair.bad + " → " + pair.good, ...pair }),
  });
  if (!res.ok) throw new Error("bad status");
  return res.json();
}

/* ---------------------------------------------------------------- prompts */

const SYSTEM_CHECK = `You are an English word-choice checker for Chinese-speaking learners (B1-B2).
Find ONLY word-choice problems: wrong collocation, wrong word class, wrong register, wrong near-synonym,
Chinglish translation. Ignore grammar, spelling and punctuation unless the word choice depends on them.
Return STRICT JSON, no markdown, in this shape:
{"flags":[{"span":"exact text from the sentence","type":"collocation|word-class|register|near-synonym",
"title":"short label, lower case","why":"one sentence a learner can reuse",
"alternatives":[{"word":"replacement","register":"neutral|warmer|formal|spoken|dated",
"note":"one line: how it differs","example":"a full example sentence"}]}]}
Rules: 0 to 3 flags; span must appear verbatim in the sentence; 2 to 3 alternatives per flag; if the sentence
is fine, return {"flags":[]}. Never rewrite the whole sentence.`;

const SYSTEM_TRANSLATE = `You translate between Chinese and English for a Grade 9 learner, and you explain
word choice. If the input is Chinese, translate it into natural English. If the input is English, improve it
without changing the meaning. Return STRICT JSON, no markdown:
{"direction":"zh2en" or "en2en",
 "literal":"a close word-for-word version (zh2en only, else empty string)",
 "translation":"the version you recommend",
 "alternatives":[{"text":"another complete version","note":"when to prefer it, one line"}],
 "notes":[{"span":"the word or phrase in question","why":"why it matters","better":"what to use instead"}]}
Give 1 to 2 alternatives and 2 to 3 notes. Keep every version a complete sentence. Never invent facts.`;

const SYSTEM_FIND = `You help a Chinese-speaking learner choose between English words.
Given a Chinese word or idea, return STRICT JSON, no markdown:
{"zh":"the Chinese word","pinyin":"pinyin","note":"one line about the choice",
"options":[{"word":"English word","register":"neutral|stronger|formal|spoken|dated",
"note":"one line: when to use this one","example":"a short example sentence"}]}
Give 3 to 4 options, ordered from the safest to the most specific. Never invent words that do not exist.`;

/* ---------------------------------------------------------------- AI call */

function aiConfig() {
  return readAI();
}

async function callProxy(base, payload) {
  const cfg = readAI() || {};
  const headers = { "Content-Type": "application/json" };
  if (cfg.code) headers["x-access-code"] = cfg.code;
  const url = (base || "").replace(/\/+$/, "") + "/check";
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
  const left = res.headers.get("x-quota-left");
  if (left) state.quota = left;
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || ("proxy " + res.status));
  }
  return res.json();
}

function proxyBase() {
  const cfg = readAI();
  if (cfg && cfg.proxy) return cfg.proxy;
  if (state.aiMode === "proxy") return "/api";   // same origin, served by app.py
  return null;
}

async function callProvider(cfg, system, user) {
  const url = cfg.base.replace(/\/+$/, "") + "/chat/completions";
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + cfg.key },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0.2,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error("provider " + res.status + (text ? ": " + text.slice(0, 120) : ""));
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "";
}

function parseJSON(text) {
  if (!text) throw new Error("empty answer");
  let s = String(text).trim();
  s = s.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const first = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (first === -1 || last === -1) throw new Error("no json");
  return JSON.parse(s.slice(first, last + 1));
}

async function aiCheck(sentence) {
  const cfg = aiConfig();
  if (cfg && cfg.key) return parseJSON(await callProvider(cfg, SYSTEM_CHECK, sentence));
  const base = proxyBase();
  if (base !== null) return callProxy(base, { kind: "check", sentence });
  throw new Error("no ai");
}

async function aiFind(word) {
  const cfg = aiConfig();
  if (cfg && cfg.key) return parseJSON(await callProvider(cfg, SYSTEM_FIND, word));
  const baseF = proxyBase();
  if (baseF !== null) return callProxy(baseF, { kind: "find", word });
  throw new Error("no ai");
}

/* ---------------------------------------------------------------- rules */

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function ruleFlags(sentence) {
  const found = [];
  RULES.forEach((rule) => {
    const re = new RegExp(rule.pattern.source, rule.pattern.flags);
    let m;
    while ((m = re.exec(sentence)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (!found.some((f) => start < f.end && end > f.start)) {
        found.push({ start, end, text: m[0], rule });
      }
      if (m.index === re.lastIndex) re.lastIndex += 1;
    }
  });
  return found.sort((a, b) => a.start - b.start);
}

/* ---------------------------------------------------------------- render */

function renderAnnotated(sentence, flags) {
  const host = $("#annotated");
  if (!flags.length) { host.hidden = true; host.innerHTML = ""; return; }
  let html = "";
  let cursor = 0;
  flags.forEach((f, i) => {
    html += escapeHtml(sentence.slice(cursor, f.start));
    html += `<button class="flag" data-i="${i}" type="button">${escapeHtml(f.text)}</button>`;
    cursor = f.end;
  });
  html += escapeHtml(sentence.slice(cursor));
  host.innerHTML = html;
  host.hidden = false;
  host.querySelectorAll(".flag").forEach((btn) => {
    btn.addEventListener("click", () => openCard(Number(btn.dataset.i)));
  });
}

function openCard(index) {
  const f = state.flags[index];
  if (!f) return;
  state.active = index;
  document.querySelectorAll(".flag").forEach((b) => {
    b.classList.toggle("is-active", Number(b.dataset.i) === index);
  });
  const rule = f.rule;
  const alts = (rule.alternatives || []).map((a) => `
    <div class="alt ${/formal|academic/.test(a.register) ? "is-gold" : "is-green"}">
      <span class="alt-word">${escapeHtml(a.word)}</span>
      <button class="btn ghost alt-save" type="button"
        data-good="${escapeHtml(a.word)}" data-note="${escapeHtml(a.note || "")}"
        data-bad="${escapeHtml(f.text)}" data-reason="${escapeHtml(rule.why)}">Save</button>
      <span class="alt-note">${escapeHtml(a.register)} · ${escapeHtml(a.note || "")}</span>
      <span class="alt-example">${escapeHtml(a.example || "")}</span>
    </div>`).join("");

  const card = $("#card");
  card.classList.remove("empty");
  card.innerHTML = `
    <div class="card-head">why this is not English</div>
    <h2 class="card-title">${escapeHtml(f.text)} <span class="arrow">→</span> ${escapeHtml(rule.title)}</h2>
    <span class="type">${escapeHtml(rule.type)}</span>
    <p class="why"><span class="why-label">Why.</span> ${escapeHtml(rule.why)}</p>
    <div class="alt-head">instead</div>${alts}`;
  card.querySelectorAll(".alt-save").forEach((btn) => {
    btn.addEventListener("click", () => savePair({
      bad: btn.dataset.bad, good: btn.dataset.good,
      reason: btn.dataset.reason + (btn.dataset.note ? " — " + btn.dataset.note : ""),
    }));
  });
}

/* ---------------------------------------------------------------- check */

function setStatus(text, kind) {
  const el = $("#status");
  el.textContent = text || "";
  el.className = "status" + (kind ? " is-" + kind : "");
}

async function runCheck() {
  await aiReady;
  const sentence = $("#sentence-input").value.trim();
  if (!sentence) { setStatus("Type a sentence first.", "warn"); return; }
  if (state.busy) return;
  state.busy = true;
  $("#check-btn").disabled = true;

  const flags = [];
  let source = "rules";
  if (state.aiMode !== "off" || aiConfig()) {
    setStatus("Asking the model…", "");
    try {
      const data = await aiCheck(sentence);
      (data.flags || []).forEach((d) => {
        const start = sentence.toLowerCase().indexOf(String(d.span || "").toLowerCase());
        if (start === -1) return;
        flags.push({
          start, end: start + String(d.span).length, text: sentence.substr(start, String(d.span).length),
          rule: {
            title: d.title || d.type || "word choice",
            type: d.type || "word choice",
            why: d.why || "This word does not fit here.",
            alternatives: (d.alternatives || []).slice(0, 3),
          },
        });
      });
      flags.sort((a, b) => a.start - b.start);
      source = "ai";
    } catch (err) {
      const msg = /limit|budget/i.test(err.message)
        ? "Daily AI budget reached — the built-in rules answered instead."
        : "AI unavailable (" + err.message + ") — used the built-in rules.";
      setStatus(msg, "warn");
    }
  }

  if (!flags.length) {
    flags.push(...ruleFlags(sentence));
    if (source === "ai" && flags.length) source = "rules";
  }

  state.flags = flags;
  const card = $("#card");
  card.className = "card empty";
  card.innerHTML = `<p class="card-empty">${flags.length
    ? "Click an underlined word to see why it does not fit, and what to use instead."
    : "No word-choice problem found in this sentence."}</p>`;
  renderAnnotated(sentence, flags);

  if (flags.length) {
    setStatus(`${flags.length} word${flags.length > 1 ? "s" : ""} to look at` +
      (source === "ai" ? " (AI)." : " (built-in rules)."), "ok");
    openCard(0);
  } else {
    setStatus(source === "ai" ? "The model found nothing to change." : "No built-in rule matched this sentence.",
      "ok");
  }

  $("#check-btn").disabled = false;
  state.busy = false;
  if (flags.length) award(5, "check");
  logCheck(sentence, flags);
}

async function logCheck(sentence, flags) {
  try {
    await apiPost({
      bad: sentence, good: "", reason: "checked",
      flags: flags.map((f) => f.rule.title),
    });
    state.mode = "local";
  } catch (err) {
    state.mode = "static";
  }
  setMode();
}

/* ---------------------------------------------------------------- save */

async function savePair(pair) {
  const entry = {
    bad: pair.bad,
    good: pair.good,
    reason: pair.reason,
    created: new Date().toISOString().slice(0, 16).replace("T", " "),
  };
  const pairs = readLocal();
  if (pairs.some((p) => p.bad === entry.bad && p.good === entry.good)) {
    setStatus("Already in your list.", "");
    return;
  }
  pairs.unshift(entry);
  writeLocal(pairs);
  try { await apiPost(entry); } catch (err) { /* static mode */ }
  renderSaved();
  award(10, "save");
  setStatus(`Saved “${entry.good}”.`, "ok");
}

/* ---------------------------------------------------------------- list */

function renderSaved() {
  const pairs = readLocal();
  const list = $("#saved-list");
  $("#count").textContent = String(pairs.length);
  $("#empty-list").hidden = pairs.length > 0;
  list.innerHTML = pairs.map((p, i) => `
    <li>
      <span class="pair"><span class="bad">${escapeHtml(p.bad)}</span><span class="arrow">→</span>${escapeHtml(p.good)}</span>
      <span class="when">${escapeHtml(p.created || "")}</span>
      <span class="reason">${escapeHtml(p.reason || "")}</span>
      <button class="remove" data-i="${i}" type="button">Remove</button>
    </li>`).join("");
  list.querySelectorAll(".remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = readLocal();
      next.splice(Number(btn.dataset.i), 1);
      writeLocal(next);
      renderSaved();
    });
  });
}

/* ---------------------------------------------------------------- translate */

async function aiTranslate(text) {
  const cfg = aiConfig();
  if (cfg && cfg.key) return parseJSON(await callProvider(cfg, SYSTEM_TRANSLATE, text));
  const baseT = proxyBase();
  if (baseT !== null) return callProxy(baseT, { kind: "translate", sentence: text });
  throw new Error("no ai");
}

function renderTranslate(data, source) {
  const host = $("#tr-out");
  const alts = (data.alternatives || []).map((a) => `
    <div class="tr-alt">
      <p class="tr-alt-text">${escapeHtml(a.text)}</p>
      <p class="tr-alt-note">${escapeHtml(a.note || "")}</p>
    </div>`).join("");
  const notes = (data.notes || []).map((n) => `
    <li class="tr-note">
      <span class="tr-note-span">${escapeHtml(n.span || "")}</span>
      <span class="tr-note-why">${escapeHtml(n.why || "")}</span>
      <span class="tr-note-better">→ ${escapeHtml(n.better || "")}</span>
    </li>`).join("");

  host.hidden = false;
  host.innerHTML = `
    <div class="tr-head">
      <span class="type">${data.direction === "zh2en" ? "Chinese → English" : "English → better English"}</span>
      <span class="status">${source === "ai" ? "written by the model" : ""}</span>
    </div>
    ${data.literal ? `<div class="tr-literal"><span class="tr-label">Word for word</span>${escapeHtml(data.literal)}</div>` : ""}
    <div class="tr-main">
      <span class="tr-label">Recommended</span>
      <p class="tr-text">${escapeHtml(data.translation || "")}</p>
      <button id="tr-copy" class="btn ghost" type="button">Copy</button>
    </div>
    ${alts ? `<div class="tr-block"><span class="tr-label">Another way to say it</span>${alts}</div>` : ""}
    ${notes ? `<div class="tr-block"><span class="tr-label">Word choices</span><ul class="tr-notes">${notes}</ul></div>` : ""}`;

  const copy = $("#tr-copy");
  if (copy) {
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(data.translation || "");
        copy.textContent = "Copied";
      } catch (e) { copy.textContent = "Copy failed"; }
    });
  }
}

async function doTranslate() {
  await aiReady;
  const text = $("#tr-input").value.trim();
  const status = $("#tr-status");
  if (!text) { status.textContent = "Type a sentence first."; status.className = "status is-warn"; return; }
  if (state.aiMode === "off" && !aiConfig()) {
    status.textContent = "Translation needs the model: open AI settings and add a key (or start app.py with one).";
    status.className = "status is-warn";
    return;
  }
  status.textContent = "Translating…";
  status.className = "status";
  try {
    const data = await aiTranslate(text);
    renderTranslate(data, "ai");
    status.textContent = "";
    award(8, "translate");
  } catch (err) {
    status.textContent = "Model unavailable: " + err.message;
    status.className = "status is-warn";
  }
}

/* ---------------------------------------------------------------- find */

function renderCandidates(entry) {
  $("#find-note").textContent = entry ? `${entry.zh}${entry.pinyin ? " · " + entry.pinyin : ""} — ${entry.note || ""}` : "";
  const host = $("#candidates");
  if (!entry) { host.innerHTML = ""; return; }
  host.innerHTML = (entry.options || []).map((o) => `
    <div class="cand">
      <div class="cand-word">${escapeHtml(o.word)}</div>
      <div class="cand-reg">${escapeHtml(o.register)}</div>
      <div class="cand-note">${escapeHtml(o.note)}</div>
      <div class="cand-example">${escapeHtml(o.example || "")}</div>
      <button class="btn ghost" type="button" data-good="${escapeHtml(o.word)}"
        data-note="${escapeHtml(o.note)}" data-zh="${escapeHtml(entry.zh)}">Save</button>
    </div>`).join("");
  host.querySelectorAll("button[data-good]").forEach((btn) => {
    btn.addEventListener("click", () => savePair({
      bad: btn.dataset.zh, good: btn.dataset.good, reason: btn.dataset.note,
    }));
  });
}

async function doFind() {
  await aiReady;
  const q = $("#zh-input").value.trim();
  if (!q) { $("#find-status").textContent = "Type a Chinese word first."; return; }

  if (state.aiMode !== "off" || aiConfig()) {
    $("#find-status").textContent = "Asking the model…";
    try {
      const data = await aiFind(q);
      $("#find-status").textContent = (data.options || []).length + " candidates (AI).";
      renderCandidates(data);
      return;
    } catch (err) {
      $("#find-status").textContent = "AI unavailable — used the bank.";
    }
  }

  const entry = CANDIDATES.find((c) => c.zh === q || c.pinyin === q || q.includes(c.zh));
  if (!entry) {
    $("#find-status").textContent = "Not in the bank — try 喜欢, 重要, 建议, 提高, 认为, 参加, 影响.";
    renderCandidates(null);
    return;
  }
  $("#find-status").textContent = entry.options.length + " candidates.";
  renderCandidates(entry);
}

/* ---------------------------------------------------------------- modes */

function setMode() {
  $("#mode").textContent = state.mode === "local"
    ? "local mode — saved to sentences.json by app.py"
    : "static build — saved on this device";
  $("#source").textContent = state.mode === "local" ? "server" : "local";
}

function quotaNote() {
  if (state.quota && state.quota !== "cached") return " · " + state.quota + " left today";
  return "";
}

function setAI(mode) {
  state.aiMode = mode;
  const on = mode !== "off";
  const cfg = readAI();
  const label = !on ? "AI off" : cfg && cfg.proxy ? "AI · proxy" : mode === "proxy" ? "AI · local" : "AI · key";
  $("#ai-label").textContent = label;
  $("#ai-dot").className = on ? "dot-on" : "dot-off";
  $("#ai-hint").hidden = on;
}

async function detectProxy() {
  try {
    const res = await fetch("/api/health", { headers: { Accept: "application/json" } });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data.ai);
  } catch (err) { return false; }
}

async function initAI() {
  const cfg = readAI();
  if (await detectProxy()) { setAI("proxy"); return; }
  if (cfg && cfg.key) { setAI("key"); return; }
  setAI("off");
}

/* ---------------------------------------------------------------- dialog */

function fillDialog() {
  const cfg = readAI() || {};
  $("#ai-base").value = cfg.base || "https://api.deepseek.com";
  $("#ai-model").value = cfg.model || "deepseek-chat";
  $("#ai-key").value = cfg.key || "";
  $("#ai-proxy").value = cfg.proxy || "";
  $("#ai-code").value = cfg.code || "";
  $("#ai-provider").value = cfg.provider || "https://api.deepseek.com|deepseek-chat";
}

function openDialog() {
  fillDialog();
  $("#ai-state").textContent = "";
  const d = $("#ai-dialog");
  if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
}

$("#ai-btn").addEventListener("click", openDialog);
$("#ai-hint-btn").addEventListener("click", openDialog);

$("#ai-provider").addEventListener("change", () => {
  const v = $("#ai-provider").value;
  if (v === "custom") return;
  const [base, model] = v.split("|");
  $("#ai-base").value = base;
  $("#ai-model").value = model;
});

$("#ai-save").addEventListener("click", async () => {
  const base = $("#ai-base").value.trim();
  const model = $("#ai-model").value.trim();
  const key = $("#ai-key").value.trim();
  if (!base || !model) { $("#ai-state").textContent = "Base URL and model are required."; return; }
  writeAI({
    base, model, key,
    proxy: $("#ai-proxy").value.trim(),
    code: $("#ai-code").value.trim(),
    provider: $("#ai-provider").value,
  });
  await initAI();
  $("#ai-state").textContent = state.aiMode === "proxy"
    ? "Saved. The local server has a key, so this browser does not need one."
    : key ? "Saved. Ask a sentence to test it." : "Saved without a key — rules only.";
  if (state.aiMode === "proxy") writeAI(null);
  fillDialog();
});

$("#ai-clear").addEventListener("click", async () => {
  writeAI(null);
  $("#ai-key").value = "";
  await initAI();
  $("#ai-state").textContent = "Key cleared.";
});


/* ---------------------------------------------------------------- account */

function renderAccount({ user, profile }) {
  const btn = $("#auth-btn");
  const label = $("#auth-label");
  const chip = $("#xp-chip");
  if (!btn) return;
  if (user) {
    label.textContent = user.email ? user.email.split("@")[0] : "Signed in";
    const xp = profile ? profile.total_xp : 0;
    chip.textContent = xp + " XP";
    chip.hidden = false;
    btn.classList.add("is-on");
  } else {
    label.textContent = Cloud.configured ? "Sign in" : "Local only";
    chip.hidden = true;
    btn.classList.remove("is-on");
  }
}

function openAuth() {
  const d = $("#auth-dialog");
  if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
  $("#auth-state").textContent = "";
  if (!Cloud.configured) {
    $("#auth-state").textContent = "Supabase is not configured yet: fill SUPABASE_URL and SUPABASE_KEY in supabase.js.";
    $("#auth-state").className = "status is-warn";
  }
}

let authMode = "in";   // "in" | "up"

function setAuthMode(mode) {
  authMode = mode;
  const up = mode === "up";
  $("#auth-title").textContent = up ? "Create an account" : "Sign in";
  $("#auth-submit").textContent = up ? "Create account" : "Sign in";
  $("#auth-toggle").textContent = up ? "I already have an account" : "Create an account";
  $("#auth-pass").setAttribute("autocomplete", up ? "new-password" : "current-password");
  $("#auth-state").textContent = "";
}

async function submitAuth() {
  const email = $("#auth-email").value.trim();
  const pass = $("#auth-pass").value;
  const state = $("#auth-state");
  if (!Cloud.configured) {
    state.textContent = "Supabase is not configured yet (see supabase.js).";
    state.className = "status is-warn";
    return;
  }
  if (!email || !pass) {
    state.textContent = "Email and password are both required.";
    state.className = "status is-warn";
    return;
  }
  $("#auth-submit").disabled = true;
  state.textContent = authMode === "up" ? "Creating the account…" : "Signing in…";
  state.className = "status";
  try {
    if (authMode === "up") {
      const res = await Cloud.signUp(email, pass);
      state.textContent = res.needsConfirm
        ? "Account created. Check your email for the confirmation link, then sign in."
        : "Account created and signed in.";
    } else {
      await Cloud.signIn(email, pass);
      state.textContent = "Signed in.";
      setTimeout(() => { const d = $("#auth-dialog"); if (d.open) d.close(); }, 600);
    }
    state.className = "status is-ok";
  } catch (err) {
    state.textContent = err.message || String(err);
    state.className = "status is-warn";
  } finally {
    $("#auth-submit").disabled = false;
  }
}

/* Award XP without blocking the UI. */
function award(amount, taskId) {
  Cloud.addXP(amount, taskId).catch(() => {});
}

/* ---------------------------------------------------------------- wiring */

function switchTab(name) {
  document.querySelectorAll(".tab").forEach((t) => {
    const on = t.dataset.tab === name;
    t.classList.toggle("is-active", on);
    t.setAttribute("aria-selected", String(on));
  });
  document.querySelectorAll(".panel").forEach((p) => {
    p.classList.toggle("is-active", p.id === "panel-" + name);
  });
}

document.querySelectorAll(".tab").forEach((t) => {
  t.addEventListener("click", () => switchTab(t.dataset.tab));
});

$("#auth-btn").addEventListener("click", openAuth);
$("#auth-submit").addEventListener("click", submitAuth);
$("#auth-toggle").addEventListener("click", () => setAuthMode(authMode === "in" ? "up" : "in"));
$("#auth-signout").addEventListener("click", async () => {
  await Cloud.signOut();
  $("#auth-state").textContent = "Signed out.";
  $("#auth-state").className = "status";
  setAuthMode("in");
});
$("#auth-pass").addEventListener("keydown", (e) => { if (e.key === "Enter") submitAuth(); });

Cloud.onChange((state) => {
  renderAccount(state);
  const signedIn = Boolean(state.user);
  $("#auth-signout").hidden = !signedIn;
  $("#auth-submit").hidden = signedIn;
  $("#auth-toggle").hidden = signedIn;
  if (signedIn) {
    $("#auth-title").textContent = "Your account";
    $("#auth-lede").textContent = "Signed in. XP and streak sync through Supabase; saved word pairs stay on this device.";
  }
});

$("#check-btn").addEventListener("click", runCheck);
$("#sentence-input").addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") runCheck();
});
$("#sentence-input").addEventListener("input", () => {
  $("#counter").textContent = String($("#sentence-input").value.length);
});
$("#sample-btn").addEventListener("click", () => {
  $("#sentence-input").value = "Last summer I very like this film, so I recommended it to my classmate.";
  $("#counter").textContent = String($("#sentence-input").value.length);
  runCheck();
});
$("#tr-btn").addEventListener("click", doTranslate);
$("#tr-sample").addEventListener("click", () => {
  $("#tr-input").value = "我昨天在图书馆借了一本很有意思的书，但是我看不懂。";
  doTranslate();
});
$("#tr-input").addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") doTranslate();
});

$("#find-btn").addEventListener("click", doFind);
$("#zh-input").addEventListener("keydown", (e) => { if (e.key === "Enter") doFind(); });

$("#export-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(readLocal(), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "my-word-pairs.json";
  a.click();
  URL.revokeObjectURL(a.href);
});
$("#clear-btn").addEventListener("click", () => {
  if (confirm("Remove all saved pairs from this device?")) { writeLocal([]); renderSaved(); }
});

/* drafts live in localStorage, per the tutorial's split between local work and cloud progress */
function wireDraft(selector, key, counterSelector) {
  const el = $(selector);
  const saved = localStorage.getItem(key);
  if (saved && !el.value) {
    el.value = saved;
    if (counterSelector) $(counterSelector).textContent = String(saved.length);
  }
  let timer = null;
  el.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => localStorage.setItem(key, el.value), 400);
  });
}
wireDraft("#sentence-input", KEY_DRAFT_CHECK, "#counter");
wireDraft("#tr-input", KEY_DRAFT_TR);

const dl = $("#zh-list");
CANDIDATES.forEach((c) => {
  const opt = document.createElement("option");
  opt.value = c.zh;
  opt.label = c.pinyin;
  dl.appendChild(opt);
});

/* demo links: ?q=<sentence>&tab=check|find|list  — handy for a class demo */
const params = new URLSearchParams(location.search);
const demoQ = params.get("q");
const demoTab = params.get("tab");
if (demoTab) switchTab(demoTab);

renderSaved();
setMode();
setAuthMode("in");
Cloud.init();
const aiReady = initAI();
fetch("/api/sentences").then(() => { state.mode = "local"; setMode(); }).catch(() => {});

if (demoQ) {
  const input = $("#sentence-input");
  input.value = demoQ;
  $("#counter").textContent = String(demoQ.length);
  if (demoTab === "translate") {
    $("#tr-input").value = demoQ;
    setTimeout(doTranslate, 400);
  } else {
    setTimeout(runCheck, 400);
  }
}
