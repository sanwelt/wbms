importScripts("config.js");
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("sender.html") });
});
const arm = () => chrome.alarms.create("lic", { periodInMinutes: 360 });
chrome.runtime.onInstalled.addListener(arm);
chrome.runtime.onStartup.addListener(arm);
chrome.alarms.onAlarm.addListener(a => { if (a.name === "lic") licVerify(); });
