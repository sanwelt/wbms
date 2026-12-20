(() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const getAll = () => chrome.storage.local.get(["run", "camps"]);
  async function update(fn) {
    const o = await getAll();
    if (!o.run || !o.camps || !o.camps[o.run.id]) return null;
    const camp = o.camps[o.run.id];
    fn(o.run, camp);
    await chrome.storage.local.set({ run: o.run, camps: o.camps });
    return { run: o.run, camp };
  }
  function waNumber() {
    try { const v = localStorage.getItem("last-wid-md") || localStorage.getItem("last-wid"); const m = v && v.match(/(\d{8,15})/); return m ? m[1] : null; } catch (e) { return null; }
  }
  { const w = waNumber(); if (w) chrome.storage.local.set({ wa_account: { number: w, at: Date.now() } }); }
  async function waitFor(fn, t = 30000, step = 300) {
    const end = Date.now() + t;
    while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(step); }
    return null;
  }

  let bar;
  function banner(text, stoppable) {
    if (!bar) {
      bar = document.createElement("div");
      bar.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:99999;background:#0e6b4d;color:#fff;padding:10px 14px;border-radius:10px;font:14px sans-serif;box-shadow:0 2px 10px #0005;max-width:320px";
      document.body.appendChild(bar);
    }
    bar.textContent = text;
    if (stoppable) {
      const b = document.createElement("button");
      b.textContent = "Stop";
      b.style.cssText = "margin-left:10px;padding:3px 10px;border-radius:6px;border:0;cursor:pointer";
      b.onclick = async () => { await update(r => { r.running = false; r.msg = "Stopped by you."; }); banner("Stopped. Resume from the Bulk Sender tab."); };
      bar.appendChild(b);
    }
  }

  const composer = () =>
    document.querySelector('footer [contenteditable="true"]') ||
    document.querySelector('[contenteditable="true"][data-tab="10"]') ||
    [...document.querySelectorAll('[contenteditable="true"][role="textbox"]')].find(e => !e.closest("#side") && !/search/i.test(e.getAttribute("aria-label") || ""));
  const dialogText = () => [...document.querySelectorAll('[role="dialog"],[data-animate-modal-popup="true"]')].map(e => e.innerText).join(" ");
  const clickEl = el => (el.closest('button,[role="button"]') || el).click();
  const SEND_SEL = '[data-icon*="send"],[aria-label="Send"],[aria-label*="Send" i],[data-testid*="send"]';
  const sendBtn = () => [...document.querySelectorAll(SEND_SEL)].find(e => !e.closest("#side"));
  const footerSend = sendBtn;
  const ceCount = () => document.querySelectorAll('[contenteditable="true"]').length;
  const captionBox = excl => [...document.querySelectorAll('[contenteditable="true"]')].filter(e => e !== excl && !e.closest("#side") && !/search/i.test(e.getAttribute("aria-label") || "")).pop();
  const isEmpty = el => !el || el.innerText.replace(/\s/g, "") === "";
  function attachButton() {
    const sel = '[data-icon="plus"],[data-icon="plus-rounded"],[data-icon="attach-menu-plus"],[data-icon="clip"],[data-icon*="attach"],[data-icon*="plus"],[aria-label="Attach"],[aria-label*="ttach" i],[title*="ttach" i]';
    let n = composer();
    for (let k = 0; n && k < 8; k++) { n = n.parentElement; const e = n && n.querySelector(sel); if (e) return e; }
    return [...document.querySelectorAll(sel)].find(e => !e.closest("#side"));
  }
  function snapshot() {
    const labels = [...new Set([...document.querySelectorAll("[aria-label]")].filter(e => !e.closest("#side")).map(e => e.getAttribute("aria-label")))].slice(0, 20);
    const icons = [...new Set([...document.querySelectorAll("[data-icon]")].map(e => e.getAttribute("data-icon")))].slice(0, 20);
    return "labels: " + labels.join(" | ") + " ; icons: " + icons.join(", ") + " ; editors: " + ceCount();
  }

  function pasteText(el, text) {
    el.focus();
    const dt = new DataTransfer(); dt.setData("text/plain", text);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }

  async function sendText(text) {
    const c = composer(); if (!c) throw new Error("Message box not found");
    pasteText(c, text); await sleep(700);
    if (isEmpty(c)) { c.focus(); document.execCommand("insertText", false, text); await sleep(500); }
    if (isEmpty(c)) throw new Error("Could not type the message");
    const b = footerSend();
    if (b) clickEl(b); else c.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
    await sleep(3000);
    const done = await waitFor(() => !document.querySelector('[data-icon="msg-time"]'), 60000);
    return !!done && isEmpty(composer());
  }

  const inputLabel = el => { const m = el.closest('li,[role="menuitem"],[role="button"],button'); return m ? ((m.innerText || "") + " " + (m.getAttribute("aria-label") || "")).trim() : ""; };
  function pickInput(media) {
    const ins = [...document.querySelectorAll('input[type="file"]')];
    if (media) return ins.find(x => !/sticker/i.test(inputLabel(x)) && /photo|video|gallery|image/i.test(inputLabel(x))) || ins.find(x => /video/.test(x.accept));
    return ins.find(x => /document/i.test(inputLabel(x)) && !/sticker/i.test(inputLabel(x))) || ins.find(x => !/image|video/.test(x.accept));
  }
  function inputsInfo() {
    return [...document.querySelectorAll('input[type="file"]')].map(x => (x.accept || "any").slice(0, 25) + "@" + inputLabel(x).replace(/\s+/g, " ").slice(0, 18)).join(" ; ") || "no file inputs";
  }
  async function sendFile(f, caption) {
    const blob = await (await fetch(f.dataUrl)).blob();
    let file = new File([blob], f.name, { type: f.type });
    if (f.type === "image/webp") {
      // WhatsApp treats WebP as a sticker, so convert it to a normal JPEG photo.
      try {
        const bmp = await createImageBitmap(blob);
        const cv = document.createElement("canvas"); cv.width = bmp.width; cv.height = bmp.height;
        const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0);
        const jb = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.92));
        file = new File([jb], f.name.replace(/\.webp$/i, "") + ".jpg", { type: "image/jpeg" });
      } catch (e) { /* keep original */ }
    }
    const baseComposer = composer(), baseCE = ceCount(), baseSend = !!sendBtn();
    const isOpen = () => (!baseSend && !!sendBtn()) || ceCount() > baseCE || (baseComposer && !document.contains(baseComposer));
    let opened = false, attachFound = false;
    try {
      const plus = attachButton();
      if (plus) {
        attachFound = true;
        clickEl(plus);
        const media = /^(image|video)\//.test(f.type);
        const input = await waitFor(() => pickInput(media), 6000);
        if (input) {
          const dt = new DataTransfer(); dt.items.add(file);
          input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true }));
          opened = !!(await waitFor(isOpen, 20000));
        }
      }
    } catch (e) { /* fall back to paste below */ }
    if (!opened) {
      if (baseComposer && document.contains(baseComposer)) {
        const dt = new DataTransfer(); dt.items.add(file); baseComposer.focus();
        baseComposer.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
        opened = !!(await waitFor(isOpen, 15000));
      }
    }
    if (!opened) throw new Error("Could not open the file preview. attach button: " + (attachFound ? "found" : "not found") + " ; file inputs: " + inputsInfo() + " ; " + snapshot());
    await sleep(1500);
    let captioned = false;
    if (caption) {
      const cap = captionBox(baseComposer);
      if (cap) { pasteText(cap, caption); await sleep(600); captioned = !isEmpty(cap); }
    }
    await sleep(800);
    const sb = sendBtn();
    if (sb) clickEl(sb);
    else {
      const cap = captionBox(baseComposer);
      if (!cap) throw new Error("Send button not found in the file preview. " + snapshot());
      cap.focus();
      cap.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
    }
    await sleep(3000);
    const closed = await waitFor(() => composer() && ceCount() <= baseCE && (baseSend || !sendBtn()) && !document.querySelector('[data-icon="msg-time"]'), 120000);
    if (!closed) throw new Error("UNCERTAIN:The file may not have finished sending. Check the chat. " + snapshot());
    return captioned;
  }

  async function sendOne(camp, f) {
    const text = camp.text || "";
    const state = await waitFor(() => {
      const d = dialogText();
      if (d && /invalid|not on whatsapp|isn.t on whatsapp/i.test(d)) return "invalid";
      return composer() ? "ok" : null;
    }, 90000);
    if (!state) return { s: "failed", note: "WhatsApp Web did not load. Are you logged in?" };
    const wa = waNumber();
    if (wa) {
      chrome.storage.local.set({ wa_account: { number: wa, at: Date.now() } });
      if (wa !== camp.senderNumber) return { s: "pending", stop: "Logged-in number +" + wa + " does not match the sender +" + camp.senderNumber + ". Log in with the right phone and resume." };
    }
    if (state === "invalid") return { s: "invalid", note: "Number is not on WhatsApp" };
    await sleep(1500);
    const cur = (await getAll()).run;
    if (!cur || !cur.running) return { s: "pending" };
    let captioned = false;
    if (f) captioned = await sendFile(f, text.length > 0 && text.length <= 1000 ? text : "");
    if (text && !captioned) {
      if (f) await sleep(1500);
      const ok = await sendText(text);
      if (!ok) return { s: "uncertain", note: "Could not confirm the message was sent. Check the chat." };
    }
    return { s: "sent" };
  }

  async function run() {
    const o = await getAll(); const rn = o.run;
    if (!rn || !rn.running || !o.camps || !o.camps[rn.id]) return;
    if (!rn.pendingNav) {
      if (o.camps[rn.id].items.some(x => x.s === "attempting")) {
        await update((r, c) => {
          c.items.forEach(x => { if (x.s === "attempting") { x.s = "uncertain"; x.note = "Page reloaded mid-send. Check the chat."; x.at = new Date().toISOString(); } });
          r.running = false; r.msg = "Paused: the page reloaded during a send. Check the chat, then resume.";
        });
        banner("Paused: the page reloaded during a send. Check the chat, then resume from the Bulk Sender tab.");
      }
      return;
    }
    const { lic } = await chrome.storage.local.get("lic");
    if (!licOk(lic)) {
      await update(r => { r.running = false; r.msg = "License is not active. Open the Bulk Sender tab to activate."; });
      banner("License is not active. Open the Bulk Sender tab to activate."); return;
    }
    const i = rn.idx, total = o.camps[rn.id].items.length;
    await update((r, c) => { r.pendingNav = false; c.items[i].s = "attempting"; });
    banner("Sending " + (i + 1) + " of " + total + "...", true);
    let res;
    try {
      const fk = "file_" + rn.id;
      const f = (await chrome.storage.local.get(fk))[fk] || null;
      res = await sendOne(o.camps[rn.id], f);
    } catch (e) { const m = String(e.message || e); res = m.startsWith("UNCERTAIN:") ? { s: "uncertain", note: m.slice(10) } : { s: "failed", note: m }; }
    const r2 = await update((r, c) => {
      const it = c.items[i];
      it.s = res.s; it.note = res.note || "";
      if (res.s !== "pending") it.at = new Date().toISOString();
      if (res.stop) { r.running = false; r.msg = res.stop; return; }
      r.fails = (res.s === "failed" || res.s === "uncertain") ? (r.fails || 0) + 1 : 0;
      if (res.s === "uncertain") { r.running = false; r.msg = "Could not confirm a send. Check the chat, then resume."; }
      else if (r.fails >= 2) { r.running = false; r.msg = "Paused after repeated errors. Open Reports to review."; }
    });
    if (!r2.run.running) { banner(r2.run.msg || "Paused. Open the Bulk Sender tab to review."); return; }
    const next = r2.camp.items.findIndex((x, k) => k > i && x.s === "pending");
    if (next < 0) { await update(r => { r.running = false; r.msg = "Campaign finished."; }); banner("Finished all numbers."); return; }
    const end = Date.now() + rnd(r2.camp.delay[0], r2.camp.delay[1]) * 1000;
    while (Date.now() < end) {
      const cur = (await getAll()).run;
      if (!cur.running) { banner("Stopped."); return; }
      banner("Done " + (i + 1) + "/" + total + ". Next in " + Math.ceil((end - Date.now()) / 1000) + "s", true);
      await sleep(1000);
    }
    await update(r => { r.idx = next; r.pendingNav = true; });
    location.href = "https://web.whatsapp.com/send?phone=" + r2.camp.items[next].n;
  }
  run();
})();
