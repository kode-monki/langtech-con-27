// "My account": Google sign-in, view/edit own registration, attendee-only links.
// The server (apps-script/Code.gs) verifies the Google ID token on every request.
const TOKEN_KEY = "ltc27-idtoken";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const FIELDS = [
  ["nameTag", "Name on your name tag", "text"], ["org", "Organization / partner", "text"], ["country", "Country you travel from", "text"],
  ["arrive", "Arrival date and flight", "text"], ["depart", "Departure date and flight", "text"],
  ["lodging", "Lodging", "select", [["shared", "Happy to share a room"], ["single", "Need a room to myself"], ["local", "Local, staying at my own home"], ["own", "Arranging my own lodging elsewhere"]]],
  ["roommate", "Roommate preference", "text"], ["dietary", "Dietary needs or allergies", "text"], ["access", "Accessibility or mobility needs", "text"],
  ["shirt", "T-shirt size", "select", [["", "No preference"], ["XS", "XS"], ["S", "S"], ["M", "M"], ["L", "L"], ["XL", "XL"], ["2XL", "2XL"], ["3XL", "3XL"]]],
  ["canPickup", "Willing to pick people up from the airport?", "select", [["", "No"], ["yes", "Yes"]]],
  ["pickupSeats", "Passengers I can take", "number"], ["pickupPhone", "Phone for pickup coordination", "tel"],
  ["pickupWhen", "When I can help", "text"],
  ["ecName", "Emergency contact name", "text"], ["ecPhone", "Emergency contact phone or email", "text"], ["notes", "Notes", "textarea"],
];
const LETTER_FIELDS = [
  ["passportName", "Full name as on passport", "text"], ["dob", "Date of birth", "date"], ["passportNumber", "Passport number", "text"],
  ["citizenship", "Citizenship", "text"], ["passportExpiry", "Passport expiry date", "date"], ["consulate", "Where you will apply (city, country)", "text"],
  ["mailAddress", "Mailing address for a signed original (if needed)", "textarea"],
];

function payload(t) { try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (e) { return null; } }
const token = () => { const t = sessionStorage.getItem(TOKEN_KEY), p = t && payload(t); return p && p.exp * 1000 > Date.now() ? t : null; };
function say(text, ok) { const m = $("msg"); m.className = ok ? "ok" : "err"; m.id = "msg"; m.textContent = text; m.style.cssText = "padding:.8rem 1rem;border-radius:10px;margin:1rem 0;" + (ok ? "background:#e6f4ea;color:#2e7d4f" : "background:#fdecea;color:#b3261e"); m.classList.remove("hidden"); }

async function api(action, extra) {
  const r = await fetch(LTC.registrationEndpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, idToken: token(), ...extra }) });
  const j = await r.json();
  if (j.error === "auth") { signOut(); throw new Error("Your sign-in expired. Please sign in again."); }
  return j;
}
function signOut() { sessionStorage.removeItem(TOKEN_KEY); if (window.google && google.accounts) google.accounts.id.disableAutoSelect(); show(); }

function input([name, label, type, opts], val) {
  const id = "f_" + name;
  let el;
  if (type === "select") el = `<select id="${id}" name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === val ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  else if (type === "textarea") el = `<textarea id="${id}" name="${name}" rows="3">${esc(val)}</textarea>`;
  else el = `<input id="${id}" name="${name}" type="${type}" value="${esc(val)}">`;
  return `<label for="${id}">${esc(label)}</label>${el}`;
}

async function load() {
  $("who").textContent = payload(token()).email;
  let j;
  try { j = await api("me"); } catch (e) { return say(e.message, false); }
  if (j.error) return say("Something went wrong. Please try again later.", false);
  $("noReg").classList.toggle("hidden", !!j.registration);
  $("acct").classList.toggle("hidden", !j.registration);
  if (!j.registration) return;
  const reg = j.registration, confirmed = reg.status === "Confirmed";
  $("statusText").textContent = reg.status;
  $("pendingNote").classList.toggle("hidden", reg.status !== "Pending review");
  $("resources").classList.toggle("hidden", !confirmed || !(j.resources || []).length);
  $("resList").innerHTML = (j.resources || []).map(r => `<div class="card"><h3><a href="${esc(r.url)}" rel="noopener">${esc(r.title)}</a></h3><p>${esc(r.description)}</p></div>`).join("");
  const editable = reg.status !== "Declined";
  const hasLetter = !!j.letter;
  $("fields").innerHTML = '<div class="two">' + FIELDS.map(f => `<div>${input(f, reg[f[0]])}</div>`).join("") + "</div>" +
    (hasLetter ? '<h3>Letter of invitation details</h3><p class="hint">Used only to prepare your letter and deleted after the conference.</p><div class="two">' + LETTER_FIELDS.map(f => `<div>${input(f, j.letter[f[0]])}</div>`).join("") + "</div>" : "");
  $("edit").querySelector("button").classList.toggle("hidden", !editable);
  $("edit").querySelectorAll("input,select,textarea").forEach(x => x.disabled = !editable);
}

$("edit").addEventListener("submit", async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData($("edit")));
  try { const j = await api("update", { fields: d }); j.ok ? say("Saved. Thank you!", true) : say("Couldn't save: " + (j.error || "unknown error"), false); }
  catch (err) { say(err.message, false); }
});
$("signOut").addEventListener("click", e => { e.preventDefault(); signOut(); });

function show() {
  const configured = LTC.googleClientId && LTC.registrationEndpoint, t = token();
  $("notConfigured").classList.toggle("hidden", !!configured);
  $("signedOut").classList.toggle("hidden", !configured || !!t);
  $("signedIn").classList.toggle("hidden", !configured || !t);
  if (configured && t) load();
  if (configured && !t) loadGoogle();
}
let gisLoaded = false;
function loadGoogle() {
  if (gisLoaded) return; gisLoaded = true;
  const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
  s.onload = () => {
    google.accounts.id.initialize({ client_id: LTC.googleClientId, callback: r => { sessionStorage.setItem(TOKEN_KEY, r.credential); show(); } });
    google.accounts.id.renderButton($("gbtn"), { theme: "filled_blue", size: "large", text: "signin_with" });
  };
  s.onerror = () => { gisLoaded = false; $("gbtn").textContent = "Couldn't reach Google. Check your connection and reload."; };
  document.head.appendChild(s);
}
show();
