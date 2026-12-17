const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const admin = require("firebase-admin");
const nodemailer = require("nodemailer");
const crypto = require("crypto");
admin.initializeApp();
const db = admin.firestore();
const { FieldValue } = admin.firestore;

/* ================= EDIT THESE ================= */
const CFG = {
  REGION: "asia-south1",
  PRODUCT: "Bulk WhatsApp Sender",
  PRICE_PAISE: 99900,                                   // Rs 999 single plan = 99900 paise
  RAZORPAY_KEY_ID: "rzp_test_REPLACE",                  // public key id (test first, live later)
  DOWNLOAD_URL: "https://YOURNAME.github.io/YOURREPO/download/",
  SMTP_HOST: "smtp.gmail.com", SMTP_PORT: 465,          // Gmail; any SMTP service works
  FROM_NAME: "Your Business Name",
  MAX_DEVICES: 1                                        // computers allowed per license
};
/* ============================================== */

const KEY_SECRET = defineSecret("RAZORPAY_KEY_SECRET");
const WEBHOOK_SECRET = defineSecret("RAZORPAY_WEBHOOK_SECRET");
const SMTP_USER = defineSecret("SMTP_USER");
const SMTP_PASS = defineSecret("SMTP_PASS");

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const cleanEmail = e => { e = String(e || "").trim().toLowerCase(); return /^\S+@\S+\.\S+$/.test(e) && e.length <= 120 ? e : ""; };
const newKey = () => crypto.randomBytes(8).toString("hex").toUpperCase().match(/.{4}/g).join("-");
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const mailer = () => nodemailer.createTransport({ host: CFG.SMTP_HOST, port: CFG.SMTP_PORT, secure: true,
  auth: { user: SMTP_USER.value(), pass: SMTP_PASS.value() } });

/* 1. Sales page: customer form (name, company, email) is saved in Firebase, then a Razorpay order is created. */
exports.createOrder = onRequest({ region: CFG.REGION, cors: true, secrets: [KEY_SECRET] }, async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  const b = req.body || {};
  const name = String(b.name || "").trim().slice(0, 80);
  const company = String(b.company || "").trim().slice(0, 100);
  const email = cleanEmail(b.email);
  if (name.length < 2 || company.length < 2 || !email)
    return res.status(400).json({ error: "Please enter your name, company name and a valid email." });
  const r = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json",
      Authorization: "Basic " + Buffer.from(CFG.RAZORPAY_KEY_ID + ":" + KEY_SECRET.value()).toString("base64") },
    body: JSON.stringify({ amount: CFG.PRICE_PAISE, currency: "INR", notes: { product: CFG.PRODUCT, name, company, email } })
  });
  const o = await r.json();
  if (!r.ok) return res.status(502).json({ error: "Could not start the payment. Try again." });
  await db.collection("orders").doc(o.id).set({ name, company, email, amount: o.amount, status: "created", createdAt: FieldValue.serverTimestamp() });
  res.json({ orderId: o.id, amount: o.amount, keyId: CFG.RAZORPAY_KEY_ID });
});

/* 2. Razorpay confirms payment -> order marked paid, license created for that email, welcome email sent. */
exports.razorpayWebhook = onRequest({ region: CFG.REGION, secrets: [WEBHOOK_SECRET, SMTP_USER, SMTP_PASS] }, async (req, res) => {
  const sig = req.get("x-razorpay-signature") || "";
  const good = crypto.createHmac("sha256", WEBHOOK_SECRET.value()).update(req.rawBody).digest("hex");
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good)))
    return res.status(400).send("bad signature");
  if (req.body.event !== "payment.captured") return res.send("ignored");

  const p = req.body.payload.payment.entity, n = p.notes || {};
  if (n.product !== CFG.PRODUCT) return res.send("not our product");
  const email = cleanEmail(n.email || p.email);
  if (!email) return res.send("no email");

  const payRef = db.collection("payments").doc(p.id), ref = db.collection("licenses").doc(email);
  await db.runTransaction(async t => {
    const [ps, ls] = await Promise.all([t.get(payRef), t.get(ref)]);   // all reads first
    if (ps.exists) return;                                              // Razorpay retry
    t.set(payRef, { email });
    if (!ls.exists)                                                     // same email paying twice keeps one license
      t.set(ref, { email, name: n.name || "", company: n.company || "", phone: p.contact || "", status: "active",
        devices: [], maxDevices: CFG.MAX_DEVICES, paymentId: p.id, amount: p.amount,
        emailed: false, createdAt: FieldValue.serverTimestamp() });
    if (p.order_id) t.set(db.collection("orders").doc(p.order_id), { status: "paid", paymentId: p.id, paidAt: FieldValue.serverTimestamp() }, { merge: true });
  });

  const lic = (await ref.get()).data();
  if (!lic.emailed) {
    await mailer().sendMail({
      from: `"${CFG.FROM_NAME}" <${SMTP_USER.value()}>`, to: email, subject: `Welcome to ${CFG.PRODUCT}`,
      html: `<p>Hi ${esc(lic.name)},</p><p>Thank you for your purchase.</p>
        <p><b>1.</b> Open the download page: <a href="${CFG.DOWNLOAD_URL}">${CFG.DOWNLOAD_URL}</a> and download the software.<br>
        <b>2.</b> Install it as shown on that page.<br>
        <b>3.</b> On the same page, enter <b>${esc(email)}</b> and click <b>Generate activation key</b>. The key is emailed to you.<br>
        <b>4.</b> Open the software, enter this email and the key, and click Activate.</p>
        <p>Your license works on 1 computer and only with this email.</p>`
    });
    await ref.update({ emailed: true });                    // if sending failed we return 500 and Razorpay retries
  }
  res.send("ok");
});

/* 3. Used by the download page (action "request") and by the software (actions "verify", "check") */
exports.license = onRequest({ region: CFG.REGION, cors: true, secrets: [SMTP_USER, SMTP_PASS] }, async (req, res) => {
  const b = req.body || {}, email = cleanEmail(b.email), deviceId = String(b.deviceId || "");
  if (!email || deviceId.length > 80) return res.status(400).json({ ok: false, valid: false, reason: "Enter a valid email." });
  const ref = db.collection("licenses").doc(email);

  /* request: check the email is a paid customer, create the key (first time only), store it, email it */
  if (b.action === "request") {
    const out = await db.runTransaction(async t => {
      const d = (await t.get(ref)).data();
      if (!d || d.status !== "active") return { ok: false, reason: "No payment found for this email. If you just paid, wait a minute and try again." };
      if (d.keySentAt && Date.now() - d.keySentAt < 60000) return { ok: false, reason: "Key already sent. Please wait a minute before asking again." };
      const key = d.key || newKey();
      t.update(ref, d.key ? { keySentAt: Date.now() } : { key, keyCreatedAt: Date.now(), keySentAt: Date.now() });
      return { ok: true, key, name: d.name };
    });
    if (!out.ok) return res.json(out);
    await mailer().sendMail({
      from: `"${CFG.FROM_NAME}" <${SMTP_USER.value()}>`, to: email, subject: `Your ${CFG.PRODUCT} activation key`,
      html: `<p>Hi ${esc(out.name)},</p><p>Your activation key:</p><p style="font:bold 24px monospace">${out.key}</p>
        <p>Open the software, enter this email (<b>${esc(email)}</b>) and this key, then click Activate.<br>The key works on 1 computer and only with this email.</p>
        <p>If you did not ask for this, you can ignore this email.</p>`
    });
    return res.json({ ok: true });
  }

  /* verify: email + key must match what is stored in Firebase; then lock to this computer */
  if (b.action === "verify") {
    const key = String(b.key || "").trim().toUpperCase();
    const out = await db.runTransaction(async t => {
      const d = (await t.get(ref)).data();
      if (!d || d.status !== "active") return { valid: false, reason: "No active license for this email." };
      if (d.lockUntil && Date.now() < d.lockUntil) return { valid: false, reason: "Too many wrong attempts. Try again in 15 minutes." };
      if (!d.key || !same(key, d.key)) {
        const tries = (d.keyTries || 0) + 1;
        t.update(ref, tries >= 5 ? { keyTries: 0, lockUntil: Date.now() + 15 * 60000 } : { keyTries: tries });
        return { valid: false, reason: d.key ? "Wrong activation key." : "Generate your activation key on the download page first." };
      }
      if (!d.devices.includes(deviceId)) {
        if (d.devices.length >= (d.maxDevices || CFG.MAX_DEVICES))
          return { valid: false, reason: "This license is already activated on another computer. Contact support to move it." };
        t.update(ref, { devices: FieldValue.arrayUnion(deviceId), keyTries: 0 });
      }
      return { valid: true, name: d.name };
    });
    return res.json(out);
  }

  /* check: periodic re-check from an already activated computer */
  if (b.action === "check") {
    const d = (await ref.get()).data();
    if (!d || d.status !== "active") return res.json({ valid: false, reason: "License is not active." });
    if (!d.devices.includes(deviceId)) return res.json({ valid: false, reason: "This computer is not activated." });
    return res.json({ valid: true, name: d.name });
  }
  res.status(400).json({ valid: false, reason: "Bad request." });
});
