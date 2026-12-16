if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
const c = document.getElementById("contact");
if (c && window.LTC) c.href = "mailto:" + LTC.contactEmail;
