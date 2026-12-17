/* ===== EDIT THESE 3 VALUES BEFORE ZIPPING THE EXTENSION ===== */
const CFG = {
  LICENSE_URL: "https://REPLACE-WITH-YOUR-license-URL",     // printed by `firebase deploy`
  BUY_URL: "https://YOURNAME.github.io/YOURREPO/",          // your sales page
  KEY_URL: "https://YOURNAME.github.io/YOURREPO/download/",  // download page where customers generate the key
  GRACE_HOURS: 72                                            // works offline this long after the last check
};

/* ===== License helpers (shared by sender page, background and content script) ===== */
async function licDevice() {
  let { deviceId } = await chrome.storage.local.get("deviceId");
  if (!deviceId) { deviceId = crypto.randomUUID(); await chrome.storage.local.set({ deviceId }); }
  return deviceId;
}
async function licCall(body) {
  const r = await fetch(CFG.LICENSE_URL, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, deviceId: await licDevice() }) });
  return r.json();
}
async function licVerify() {
  const { lic } = await chrome.storage.local.get("lic");
  if (!lic || !lic.email) return { valid: false, reason: "Not activated." };
  try {
    const d = await licCall({ action: "check", email: lic.email });
    const next = { email: lic.email, valid: !!d.valid, reason: d.reason || "", checkedAt: Date.now() };
    await chrome.storage.local.set({ lic: next });
    return next;
  } catch (e) {
    return { ...lic, reason: lic.valid ? "" : "Could not reach the license server. Check your internet." };
  }
}
function licOk(lic) { return !!(lic && lic.valid && Date.now() - lic.checkedAt < CFG.GRACE_HOURS * 3600e3); }

/* If this page is opened as a plain file (not installed as an extension), explain instead of showing the app. */
if (typeof document !== "undefined" && !(window.chrome && chrome.storage)) {
  document.addEventListener("DOMContentLoaded", () => {
    const l = document.getElementById("lock");
    if (l) l.innerHTML = "<h2>Please install the extension first</h2><p>This page cannot be opened directly. Unzip the download to a permanent folder, open <b>chrome://extensions</b>, turn on <b>Developer mode</b>, click <b>Load unpacked</b> and choose the <b>bulk-wa-ext</b> folder. Then click the extension icon in the toolbar.</p>";
  });
}
