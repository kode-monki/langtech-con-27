if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
const c = document.getElementById("contact");
if (c && window.LTC) c.href = "mailto:" + LTC.contactEmail;

// Any element with class "contact-email" shows the conference contact address.
document.querySelectorAll(".contact-email").forEach(el => { if (window.LTC) { el.textContent = LTC.contactEmail; if (el.tagName === "A") el.href = "mailto:" + LTC.contactEmail; } });
