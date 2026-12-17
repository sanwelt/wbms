const $ = id => document.getElementById(id);
const get = k => chrome.storage.local.get(k);
const set = o => chrome.storage.local.set(o);
const uid = () => Math.random().toString(36).slice(2, 10);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fmt = n => n.startsWith("91") && n.length === 12 ? "+91 " + n.slice(2, 7) + " " + n.slice(7) : "+" + n;
const when = t => t ? new Date(t).toLocaleString() : "";
let editingId = null, newFile = null, removeFile = false, repId = null;

/* ---------- license ---------- */
$("buyLink").href = CFG.BUY_URL; $("keyLink").href = CFG.KEY_URL;
async function applyLock() {
  const { lic } = await get("lic");
  document.body.classList.toggle("locked", !licOk(lic));
  if (lic && !lic.valid && lic.reason && lic.reason !== "Not activated.") licSay(lic.reason, true);
}
const licSay = (t, bad) => { $("licMsg").className = "hint" + (bad ? " bad" : ""); $("licMsg").textContent = t; };
$("licBtn").onclick = async () => {
  const email = $("licEmail").value.trim().toLowerCase(), key = $("licKey").value.trim().toUpperCase();
  if (!email || !key) return licSay("Enter your email and the activation key.", true);
  licSay("Checking...");
  try {
    const d = await licCall({ action: "verify", email, key });
    if (d.valid) { await set({ lic: { email, valid: true, reason: "", checkedAt: Date.now() } }); licSay(""); }
    else licSay(d.reason || "Could not activate.", true);
  } catch (e) { licSay("Could not reach the license server. Check your internet.", true); }
  applyLock();
};

/* ---------- tabs ---------- */
document.querySelectorAll("nav button").forEach(b => b.onclick = () => show(b.dataset.tab));
function show(t) {
  ["senders", "camps", "report"].forEach(x => {
    $("tab-" + x).hidden = x !== t;
    document.querySelector('nav [data-tab="' + x + '"]').classList.toggle("on", x === t);
  });
  if (t === "report") renderReport();
}
async function openWA(n) {
  const url = n ? "https://web.whatsapp.com/send?phone=" + n : "https://web.whatsapp.com/";
  const tabs = await chrome.tabs.query({ url: "https://web.whatsapp.com/*" });
  if (tabs.length) chrome.tabs.update(tabs[0].id, { url, active: true }); else chrome.tabs.create({ url });
}
$("openWA").onclick = () => openWA();

/* ---------- numbers ---------- */
function norm(raw, cc) {
  let d = raw.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  if (cc === "91") {
    if (d.length === 10 && /^[6-9]/.test(d)) return "91" + d;
    if (d.length === 11 && d[0] === "0" && /^[6-9]/.test(d[1])) return "91" + d.slice(1);
    if (d.length === 12 && d.startsWith("91") && /^[6-9]/.test(d[2])) return d;
    return null;
  }
  if (d.length >= 7 && d.length <= 10) return cc + d;
  if (d.length >= 11 && d.length <= 15) return d;
  return null;
}
function parse() {
  const cc = ($("cc").value || "").replace(/\D/g, "") || "91";
  const parts = $("nums").value.split(/[\n,;\t]+/).map(x => x.trim()).filter(Boolean);
  const seen = new Set(), valid = [], bad = []; let dups = 0;
  parts.forEach(p => { const n = norm(p, cc); if (!n) bad.push(p); else if (seen.has(n)) dups++; else { seen.add(n); valid.push(n); } });
  return { valid, bad, dups };
}
function info() {
  const a = parse();
  $("numInfo").innerHTML = a.valid.length + " valid" + (a.dups ? ", " + a.dups + " duplicate(s) removed" : "") +
    (a.bad.length ? ' <span class="bad">, ' + a.bad.length + " invalid: " + esc(a.bad.slice(0, 5).join(" | ")) + "</span>" : "");
}
$("nums").oninput = info; $("cc").oninput = info;
$("numFile").onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => { $("nums").value = ($("nums").value.trim() ? $("nums").value.trim() + "\n" : "") + r.result; info(); };
  r.readAsText(f); e.target.value = "";
};
$("file").onchange = e => {
  const f = e.target.files[0]; newFile = null; removeFile = false; $("fi").textContent = "";
  if (!f) return;
  const r = new FileReader();
  r.onload = () => { newFile = { name: f.name, type: f.type || "application/octet-stream", dataUrl: r.result }; $("fi").textContent = f.name + " (" + Math.round(f.size / 1024) + " KB) ready"; };
  r.readAsDataURL(f);
};

/* ---------- senders ---------- */
$("addSender").onclick = async () => {
  const name = $("sName").value.trim();
  let num = $("sNum").value.replace(/\D/g, ""); if (num.length === 10) num = "91" + num;
  if (!name || num.length < 11) return alert("Enter a name and the full number with country code, e.g. 919876543210.");
  const { senders = [] } = await get("senders");
  if (senders.some(s => s.number === num)) return alert("That number is already registered.");
  senders.push({ id: uid(), name, number: num });
  await set({ senders }); $("sName").value = ""; $("sNum").value = "";
};
async function renderSenders() {
  const { senders = [], wa_account } = await get(["senders", "wa_account"]);
  $("waNow").textContent = wa_account ? "WhatsApp Web was last seen logged in as +" + wa_account.number + "." : "Open WhatsApp Web and scan the QR code to link a sender number.";
  $("sRows").innerHTML = senders.length ? senders.map(s => {
    const linked = wa_account && wa_account.number === s.number;
    return `<tr><td><strong>${esc(s.name)}</strong></td><td>${fmt(s.number)}</td><td class="${linked ? "ok" : "hint"}">${linked ? "Linked and logged in" : "Not the logged-in account"}</td><td><button class="sm" data-del="${s.id}">Remove</button></td></tr>`;
  }).join("") : '<tr><td class="hint">No sender registered yet.</td></tr>';
  const sel = $("cSender"), cur = sel.value;
  sel.innerHTML = senders.map(s => `<option value="${s.id}">${esc(s.name)} (${fmt(s.number)})</option>`).join("") || '<option value="">Register a sender first</option>';
  if (cur) sel.value = cur;
}
$("sRows").onclick = async e => {
  const id = e.target.dataset.del; if (!id) return;
  if (!confirm("Remove this sender?")) return;
  const { senders = [] } = await get("senders"); await set({ senders: senders.filter(s => s.id !== id) });
};

/* ---------- campaigns ---------- */
function statusOf(c, run) {
  const pend = c.items.filter(x => x.s === "pending").length;
  if (run && run.running && run.id === c.id) return "Running";
  if (!pend && c.items.length) return "Completed";
  if (pend < c.items.length) return "Paused";
  return "Draft";
}
async function renderCamps() {
  const { camps = {}, run } = await get(["camps", "run"]);
  const list = Object.values(camps).sort((a, b) => b.created.localeCompare(a.created));
  $("cRows").innerHTML = list.length ? list.map(c => {
    const sent = c.items.filter(x => x.s === "sent").length, st = statusOf(c, run), running = st === "Running";
    return `<tr><td><strong>${esc(c.name)}</strong></td><td>${esc(c.senderName)}</td><td>${sent} / ${c.items.length}</td><td>${st}</td><td>
      ${running ? `<button class="sm" data-a="stop" data-id="${c.id}">Stop</button>` : `<button class="sm p" data-a="send" data-id="${c.id}">${st === "Paused" ? "Resume" : "Send"}</button> <button class="sm" data-a="edit" data-id="${c.id}">Edit</button>`}
      <button class="sm" data-a="report" data-id="${c.id}">Report</button> <button class="sm" data-a="copy" data-id="${c.id}">Duplicate</button> <button class="sm" data-a="del" data-id="${c.id}">Delete</button></td></tr>`;
  }).join("") : '<tr><td class="hint">No campaigns yet. Create one below.</td></tr>';
  $("runMsg").textContent = run && run.msg ? run.msg : "";
}
$("cRows").onclick = async e => {
  const a = e.target.dataset.a, id = e.target.dataset.id; if (!a) return;
  const { camps = {} } = await get("camps"); const c = camps[id]; if (!c) return;
  if (a === "send") return startCamp(id);
  if (a === "stop") { const { run } = await get("run"); if (run) { run.running = false; run.msg = "Stopped by you."; await set({ run }); } return; }
  if (a === "report") { repId = id; show("report"); return; }
  if (a === "edit") return loadForm(c);
  if (a === "copy") {
    const n = { ...c, id: uid(), name: c.name + " (copy)", created: new Date().toISOString(), items: c.items.map(x => ({ n: x.n, s: "pending", note: "" })) };
    camps[n.id] = n; const f = (await get("file_" + id))["file_" + id];
    await set({ camps, ...(f ? { ["file_" + n.id]: f } : {}) }); return;
  }
  if (a === "del") {
    if (!confirm("Delete this campaign and its report?")) return;
    delete camps[id]; await set({ camps }); await chrome.storage.local.remove("file_" + id);
  }
};
async function loadForm(c) {
  editingId = c.id; newFile = null; removeFile = false;
  $("formTitle").textContent = "Edit campaign: " + c.name;
  $("cName").value = c.name; $("cc").value = c.cc || "91"; $("nums").value = c.numbersRaw; $("msg").value = c.text;
  $("dmin").value = c.delay[0]; $("dmax").value = c.delay[1];
  if ((await get("senders")).senders?.some(s => s.id === c.senderId)) $("cSender").value = c.senderId;
  const f = (await get("file_" + c.id))["file_" + c.id];
  $("fi").innerHTML = f ? "Current file: " + esc(f.name) + ' <button class="sm" id="rmFile">Remove file</button>' : "";
  if (f) $("rmFile").onclick = () => { removeFile = true; $("fi").textContent = "File will be removed on save."; };
  info(); $("formTitle").scrollIntoView();
}
function clearForm() {
  editingId = null; newFile = null; removeFile = false;
  $("formTitle").textContent = "New campaign";
  ["cName", "nums", "msg"].forEach(i => $(i).value = ""); $("file").value = ""; $("fi").textContent = ""; info();
}
$("cancelEdit").onclick = clearForm;

async function saveCamp() {
  const { senders = [], camps = {}, run } = await get(["senders", "camps", "run"]);
  const sender = senders.find(s => s.id === $("cSender").value);
  if (!sender) { alert("Register a sender number first."); return null; }
  const a = parse();
  if (!a.valid.length) { alert("No valid phone numbers."); return null; }
  const text = $("msg").value;
  const old = editingId ? camps[editingId] : null;
  if (old && run && run.running && run.id === old.id) { alert("Stop this campaign before editing it."); return null; }
  const hasFile = newFile || (old && !removeFile && (await get("file_" + old.id))["file_" + old.id]);
  if (!text.trim() && !hasFile) { alert("Add a message or a file."); return null; }
  if (a.bad.length && !confirm(a.bad.length + " invalid entries will be skipped. Continue with " + a.valid.length + " numbers?")) return null;
  const prev = {}; if (old) old.items.forEach(x => prev[x.n] = x);
  const min = Math.max(3, +$("dmin").value || 10), max = Math.max(min, +$("dmax").value || 25);
  const id = old ? old.id : uid();
  camps[id] = {
    id, name: $("cName").value.trim() || "Campaign " + (Object.keys(camps).length + 1),
    senderId: sender.id, senderNumber: sender.number, senderName: sender.name,
    cc: $("cc").value, numbersRaw: $("nums").value, text, delay: [min, max],
    items: a.valid.map(n => prev[n] || { n, s: "pending", note: "" }),
    created: old ? old.created : new Date().toISOString(), updated: new Date().toISOString()
  };
  await set({ camps });
  if (newFile) await set({ ["file_" + id]: newFile }); else if (removeFile) await chrome.storage.local.remove("file_" + id);
  clearForm(); return id;
}
$("saveOnly").onclick = saveCamp;
$("saveSend").onclick = async () => { const id = await saveCamp(); if (id) startCamp(id); };

async function startCamp(id) {
  const lic = await licVerify(); await applyLock();
  if (!licOk(lic)) return alert("Your license is not active. " + (lic.reason || ""));
  const { camps = {}, run } = await get(["camps", "run"]); const c = camps[id];
  if (run && run.running) return alert("Another campaign is running. Stop it first.");
  const i = c.items.findIndex(x => x.s === "pending");
  if (i < 0) return alert("No pending numbers. Use Re-queue errors in Reports, or edit the campaign.");
  const pend = c.items.filter(x => x.s === "pending").length;
  if (!confirm("Send to " + pend + " number(s) from " + c.senderName + " (+" + c.senderNumber + ")?\nKeep the WhatsApp Web tab visible until it finishes.")) return;
  await set({ run: { id, idx: i, running: true, pendingNav: true, fails: 0, msg: "" } });
  openWA(c.items[i].n);
}

/* ---------- reports ---------- */
const csv = rows => rows.map(r => r.map(v => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
function dl(name, rows) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv(rows)], { type: "text/csv" })); a.download = name; a.click();
}
async function renderReport() {
  const { camps = {} } = await get("camps");
  const list = Object.values(camps).sort((a, b) => b.created.localeCompare(a.created));
  if (!repId || !camps[repId]) repId = list[0] && list[0].id;
  $("repSel").innerHTML = list.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("") || "<option>No campaigns</option>";
  if (repId) $("repSel").value = repId;
  const c = camps[repId]; if (!c) { $("repStats").textContent = ""; $("repSent").innerHTML = $("repErr").innerHTML = ""; return; }
  const sent = c.items.filter(x => x.s === "sent"), errs = c.items.filter(x => ["invalid", "failed", "uncertain"].includes(x.s)), pend = c.items.filter(x => x.s === "pending").length;
  $("repStats").innerHTML = `<span class="stat">Total ${c.items.length}</span><span class="stat ok">Sent ${sent.length}</span><span class="stat bad">Errors ${errs.length}</span><span class="stat">Pending ${pend}</span><span class="stat">Sender ${esc(c.senderName)} (+${c.senderNumber})</span>`;
  $("repSent").innerHTML = sent.map((x, i) => `<tr><td>${i + 1}</td><td>${fmt(x.n)}</td><td>${when(x.at)}</td></tr>`).join("");
  $("repErr").innerHTML = errs.map((x, i) => `<tr><td>${i + 1}</td><td>${fmt(x.n)}</td><td class="s-${x.s}">${x.s}</td><td>${esc(x.note)}</td><td>${when(x.at)}</td></tr>`).join("");
}
$("repSel").onchange = e => { repId = e.target.value; renderReport(); };
async function curCamp() { const { camps = {} } = await get("camps"); return camps[repId]; }
$("dlSent").onclick = async () => { const c = await curCamp(); if (c) dl(c.name + "-sent.csv", [["Number", "Time"], ...c.items.filter(x => x.s === "sent").map(x => [fmt(x.n), when(x.at)])]); };
$("dlErr").onclick = async () => { const c = await curCamp(); if (c) dl(c.name + "-errors.csv", [["Number", "Status", "Reason", "Time"], ...c.items.filter(x => ["invalid", "failed", "uncertain"].includes(x.s)).map(x => [fmt(x.n), x.s, x.note, when(x.at)])]); };
$("dlAll").onclick = async () => { const c = await curCamp(); if (c) dl(c.name + "-full-report.csv", [["Number", "Status", "Reason", "Time"], ...c.items.map(x => [fmt(x.n), x.s, x.note, when(x.at)])]); };
$("requeue").onclick = async () => {
  const { camps = {} } = await get("camps"); const c = camps[repId]; if (!c) return;
  if (!confirm("Failed and uncertain numbers may already have received the message. Check them in WhatsApp first. Re-queue them anyway?")) return;
  c.items.forEach(x => { if (["failed", "uncertain", "invalid"].includes(x.s)) { x.s = "pending"; x.note = ""; x.at = null; } });
  await set({ camps });
};

chrome.storage.onChanged.addListener(() => { applyLock(); renderSenders(); renderCamps(); if (!$("tab-report").hidden) renderReport(); });
renderSenders(); renderCamps(); info();
applyLock(); licVerify().then(applyLock);
