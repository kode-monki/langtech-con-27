// "My account": Google sign-in, view/edit own registration, attendee-only links.
// The server (apps-script/Code.gs) verifies the Google ID token on every request.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const FIELDS = [
  ["nameTag", "Name on your name tag", "text"], ["country", "Country you travel from", "country"],
  ["arriveDate", "Arrival date", "date"], ["arriveTime", "Landing time", "time"], ["arriveFlight", "Arrival flight", "text"],
  ["departDate", "Departure date", "date"], ["departTime", "Takeoff time", "time"], ["departFlight", "Departure flight", "text"],
  ["lodging", "Lodging", "select", [["shared", "Happy to share a room"], ["single", "Need a room to myself"], ["local", "Local, staying at my own home"], ["own", "Arranging my own lodging elsewhere"]]],
  ["roommate", "Roommate preference", "text"], ["dietary", "Dietary needs or allergies", "text"], ["access", "Accessibility or mobility needs", "text"],
  ["shirt", "T-shirt size", "select", [["", "No preference"], ["XS", "XS"], ["S", "S"], ["M", "M"], ["L", "L"], ["XL", "XL"], ["2XL", "2XL"], ["3XL", "3XL"]]],
  ["canPickup", "I'm willing to pick people up from the airport (GRR) or take them back", "check"],
  ["pickupSeats", "Passengers I can take", "number"], ["pickupPhone", "Phone for pickup coordination", "tel"],
  ["pickupWhen", "When I can help", "text"],
  ["inDirectory", "Include me in the attendee directory", "check"],
  ["showEmail", "Show my email address to other attendees in the directory", "check"],
  ["noPhoto", "For security reasons, please don't take my picture", "check"],
  ["bio", "Directory bio (up to 500 characters)", "textarea"], ["signal", "Signal number", "tel"], ["whatsapp", "WhatsApp number", "tel"],
  ["ecName", "Emergency contact name", "text"], ["ecPhone", "Emergency contact phone or email", "text"], ["notes", "Notes", "textarea"],
];
const LETTER_FIELDS = [
  ["passportName", "Full name as on passport", "text"], ["dob", "Date of birth", "date"], ["passportNumber", "Passport number", "text"],
  ["citizenship", "Citizenship", "text"], ["passportExpiry", "Passport expiry date", "date"], ["consulate", "Where you will apply (city, country)", "text"],
  ["mailAddress", "Mailing address for a signed original (if needed)", "textarea"],
];

function say(text, ok) { const m = $("msg"); m.className = ok ? "ok" : "err"; m.id = "msg"; m.textContent = text; m.style.cssText = "padding:.8rem 1rem;border-radius:10px;margin:1rem 0;" + (ok ? "background:#e6f4ea;color:#2e7d4f" : "background:#fdecea;color:#b3261e"); m.classList.remove("hidden"); }

const api = LTCAuth.api, signOut = LTCAuth.signOut, token = LTCAuth.token;

function input([name, label, type, opts], val) {
  const id = "f_" + name;
  let el;
  if (type === "check") return `<label class="opt" for="${id}"><input type="checkbox" id="${id}" name="${name}" value="yes"${val === "yes" ? " checked" : ""}> ${esc(label)}</label>`;
  if (type === "select") el = `<select id="${id}" name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === val ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  else if (type === "textarea") el = `<textarea id="${id}" name="${name}" rows="3">${esc(val)}</textarea>`;
  else if (type === "country") el = `<input id="${id}" name="${name}" list="countryList" autocomplete="off" value="${esc(val)}">`;
  else el = `<input id="${id}" name="${name}" type="${type}" value="${esc(val)}">`;
  return `<label for="${id}">${esc(label)}</label>${el}`;
}

async function load() {
  $("who").textContent = LTCAuth.email();
  let j;
  try { j = await api("me"); } catch (e) { return say(e.message, false); }
  if (j.error) return say("Something went wrong: " + j.error, false);
  $("adminLink").classList.toggle("hidden", !j.isAdmin);
  $("noReg").classList.toggle("hidden", !!j.registration);
  $("acct").classList.toggle("hidden", !j.registration);
  if (!j.registration) return;
  const reg = j.registration, confirmed = reg.status === "Confirmed";
  $("statusText").textContent = reg.status;
  $("mySessions").classList.toggle("hidden", !(j.mySessions || []).length);
  $("mySessList").innerHTML = (j.mySessions || []).map(s => `<div class="card"><strong>${esc(s.title)}</strong><br><span class="hint">${esc(s.date)} · ${esc(s.start)}–${esc(s.end)}${s.room ? " · " + esc(s.room) : ""}</span></div>`).join("");
  $("pendingNote").classList.toggle("hidden", reg.status !== "Pending review");
  $("resources").classList.toggle("hidden", !confirmed || !(j.resources || []).length);
  $("resList").innerHTML = (j.resources || []).map(r => `<div class="card"><h3><a href="${esc(r.url)}" rel="noopener">${esc(r.title)}</a></h3><p>${esc(r.description)}</p></div>`).join("");
  const editable = reg.status !== "Declined";
  const hasLetter = !!j.letter;
  fillCountryList($("countryList"));
  const by = {}; FIELDS.forEach(f => by[f[0]] = f);
  const cell = k => `<div>${input(by[k], reg[k])}</div>`;
  const grid = keys => '<div class="two">' + keys.map(cell).join("") + "</div>";
  const flights = (a, b, c2) => '<div class="three">' + [a, b, c2].map(cell).join("") + "</div>";
  const section = (title, body) => `<fieldset><legend>${title}</legend>${body}</fieldset>`;
  $("fields").innerHTML =
    section("About you", grid(["nameTag", "country"])) +
    section("Travel", flights("arriveDate", "arriveTime", "arriveFlight") + flights("departDate", "departTime", "departFlight")) +
    section("Lodging and needs", grid(["lodging", "roommate"]) + cell("dietary") + cell("access")) +
    section("Profile and extras", cell("inDirectory") + cell("showEmail") + cell("noPhoto") + cell("bio") + flights("signal", "whatsapp", "shirt")) +
    section("Airport pickup", cell("canPickup") + '<div id="pickupFields">' + grid(["pickupSeats", "pickupPhone"]) + cell("pickupWhen") + "</div>") +
    section("Emergency contact", grid(["ecName", "ecPhone"])) +
    section("Anything else", grid(["notes"]).replace('class="two"', 'class="one"')) +
    (hasLetter ? '<h3>Letter of invitation details</h3><p class="hint">Used only to prepare your letter and deleted after the conference.</p><div class="two">' + LETTER_FIELDS.map(f => `<div>${input(f, j.letter[f[0]])}</div>`).join("") + "</div>" : "");
  // Mark what is required: country always; the pickup phone number while pickups are ticked.
  const star = (id, on) => { const l = document.querySelector(`label[for=${id}]`); if (l) l.innerHTML = l.innerHTML.replace(/ <span class="req">\*<\/span>$/, "") + (on ? ' <span class="req">*</span>' : ""); };
  star("f_country", true);
  const pk = () => { const on = $("f_canPickup").checked; $("pickupFields").classList.toggle("hidden", !on); star("f_pickupPhone", on); $("f_pickupPhone").required = on; };
  $("f_canPickup").addEventListener("change", pk); pk();
  $("edit").querySelector("button").classList.toggle("hidden", !editable);
  $("edit").querySelectorAll("input,select,textarea").forEach(x => x.disabled = !editable);
}

$("edit").addEventListener("submit", async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData($("edit")));
  $("edit").querySelectorAll("input[type=checkbox]").forEach(x => { d[x.name] = x.checked ? "yes" : ""; });
  if ("country" in d) { const c = canonicalCountry(d.country); if (!c) return say("Please choose your country from the list.", false); d.country = c; }
  if (d.canPickup === "yes" && !(d.pickupPhone || "").trim()) { $("f_pickupPhone").focus(); return say("Please add a phone number we can use to coordinate airport pickups (or untick the pickup box).", false); }
  const btn = $("edit").querySelector("button[type=submit]");
  btn.textContent = "Saving…"; btn.disabled = true; btn.classList.remove("saved");
  try {
    const j = await api("update", { fields: d });
    if (j.ok) { say("Saved. Thank you!", true); btn.textContent = "✓ Saved"; btn.classList.add("saved"); }
    else { say("Couldn't save: " + (j.error || "unknown error"), false); btn.textContent = "Save changes"; }
  } catch (err) { say(err.message, false); btn.textContent = "Save changes"; }
  btn.disabled = false;
});
// Editing again turns the button back into a normal "Save changes".
$("edit").addEventListener("input", () => { const b = $("edit").querySelector("button[type=submit]"); if (b.classList.contains("saved")) { b.classList.remove("saved"); b.textContent = "Save changes"; } });
$("signOut").addEventListener("click", e => { e.preventDefault(); signOut(); });

function show() {
  const configured = LTCAuth.configured(), t = LTCAuth.token();
  $("notConfigured").classList.toggle("hidden", !!configured);
  $("intro").classList.toggle("hidden", !!t);
  $("signedOut").classList.toggle("hidden", !configured || !!t);
  $("signedIn").classList.toggle("hidden", !configured || !t);
  if (configured && t) load();
  if (configured && !t) LTCAuth.renderButton($("gbtn"));
}
LTCAuth.onChange(show);
show();
