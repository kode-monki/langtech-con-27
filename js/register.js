const TEAMS = ["Leadership","LT Use","Ops","Alphatiles","Paratext","Bloom","Keyman","Flex","FieldWorks","Scripture Forge","Audio","Aero","Audio Project Manager","AI","Alpha2","Faithbridge","AQuA","WSTech"];
const f = document.getElementById("reg"), st = document.getElementById("status");
fillCountryList(document.getElementById("countryList"));
document.getElementById("teams").innerHTML = TEAMS.map(t => `<label class="opt" style="display:inline-block;margin-right:1rem"><input type="checkbox" name="team" value="${t}">${t}</label>`).join("");
if (!LTC.registrationEndpoint) document.getElementById("preview").classList.remove("hidden");
const show = (el, on) => el.classList.toggle("hidden", !on);
const letterBox = document.getElementById("letterBox"), mailBox = document.getElementById("mailBox");
const letterFields = ["passportName","dob","passportNumber","citizenship","passportExpiry"];
const guestBox = document.getElementById("guestBox"), teamBox = document.getElementById("teamBox");
function sync() {
  const cat = f.category.value, guest = cat === "guest";
  show(guestBox, guest); f.invitedBy.required = guest; f.whyAttend.required = guest;
  show(teamBox, cat === "lt");
  const local = f.lodging.value === "local";
  show(document.getElementById("flightBox"), !local);
  show(document.getElementById("dirBox"), f.inDirectory.checked);
  const pick = f.canPickup.checked; show(document.getElementById("pickupDetails"), pick); f.pickupPhone.required = pick;
  const abroad = f.fromAbroad.value === "yes" && f.usCitizen.value === "no";
  show(document.getElementById("visaBox"), abroad);
  f.querySelectorAll("[name=visa]").forEach(r => r.required = abroad);
  const v = abroad ? f.visa.value : "no", need = abroad && (v === "yes" || v === "unsure");
  show(letterBox, need); letterFields.forEach(n => f[n].required = need);
  const m = f.mailedOriginal.checked; show(mailBox, m && need); f.mailAddress.required = m && need;
}
f.addEventListener("change", sync); sync();
// Name tag follows given + family name while typing, until the person edits the name tag themselves.
let tagEdited = false;
const tagFromName = () => [f.givenName.value.trim(), f.familyName.value.trim()].filter(Boolean).join(" ");
const syncTag = () => { if (!tagEdited) f.nameTag.value = tagFromName(); };
["keyup", "input"].forEach(ev => { f.givenName.addEventListener(ev, syncTag); f.familyName.addEventListener(ev, syncTag); });
f.nameTag.addEventListener("input", () => { tagEdited = f.nameTag.value.trim() !== "" && f.nameTag.value !== tagFromName(); });
f.addEventListener("reset", () => { tagEdited = false; });
// Country must be one from the list (common short forms like "USA" are accepted).
f.country.addEventListener("input", () => f.country.setCustomValidity(""));
f.country.addEventListener("change", () => { const c = canonicalCountry(f.country.value); if (c) f.country.value = c; });
f.passportExpiry.addEventListener("change", () => {
  const limit = new Date("2028-03-18"); // six months after the conference
  show(document.getElementById("expWarn"), f.passportExpiry.value && new Date(f.passportExpiry.value) < limit);
});
function say(msg, ok) { st.className = ok ? "ok" : "err"; st.textContent = msg; st.classList.remove("hidden"); st.scrollIntoView({ block: "nearest" }); }
f.addEventListener("submit", async e => {
  e.preventDefault();
  const country = canonicalCountry(f.country.value);
  f.country.setCustomValidity(country ? "" : "Please choose a country from the list.");
  if (country) f.country.value = country;
  if (!f.checkValidity()) { f.reportValidity(); return; }
  if (f.website.value) return; // honeypot: bots fill hidden fields
  if (f.category.value === "lt" && !f.querySelector("[name=team]:checked") && !f.teamOther.value.trim()) { say("Please choose your team, or enter it under \"Other team or group\".", false); return; }
  const d = Object.fromEntries(new FormData(f)); delete d.website; d.role = "Attendee"; if (!d.nameTag.trim()) d.nameTag = tagFromName(); d.pickupWhen = [...f.querySelectorAll("[name=pickupWhen]:checked")].map(x => x.value).join(", "); d.canPickup = f.canPickup.checked ? "yes" : "";
  d.noPhoto = f.noPhoto.checked ? "yes" : ""; d.inDirectory = f.inDirectory.checked ? "yes" : ""; d.showEmail = f.inDirectory.checked && f.showEmail.checked ? "yes" : "";
  if (!f.inDirectory.checked) { d.bio = ""; d.signal = ""; d.whatsapp = ""; } d.team = [...f.querySelectorAll("[name=team]:checked")].map(x => x.value).join(", ");
  if (d.fromAbroad !== "yes" || d.usCitizen !== "no") d.visa = "no";
  d.submittedAt = new Date().toISOString();
  const btn = document.getElementById("submit"); btn.disabled = true;
  if (!LTC.registrationEndpoint) { say("Preview mode: your answers were not sent. Nothing was stored.", true); btn.disabled = false; return; }
  try {
    // text/plain avoids a CORS preflight, which Apps Script web apps do not answer.
    await fetch(LTC.registrationEndpoint, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(d) });
    f.reset(); sync();
    st.dataset.after = "1";
    const guest = d.category === "guest";
    say(guest ? "Thank you! Your request was received. The organizers will review it and email you. You can sign in on the My account page with Google to see its status." : "Thank you! You're registered. A confirmation email is on its way" + (d.visa === "yes" || d.visa === "unsure" ? ", and we will send your letter of invitation within five business days." : "."), true);
  } catch (err) { say("Sorry, we couldn't send your registration. Please check your connection and try again, or email us.", false); }
  btn.disabled = false;
});
