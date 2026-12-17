/**
 * LangTech Con '27 registration backend (Google Apps Script).
 * Deploy: Extensions > Apps Script in a Google Sheet owned by the organizers,
 * paste this file, Deploy > New deployment > Web app,
 * Execute as: Me, Who has access: Anyone. Put the /exec URL in js/config.js.
 *
 * - LT team members are "Confirmed". Other registrants are "Pending review";
 *   change Status to Confirmed or Declined in the sheet, then run "Send decision emails".
 * - Passport data goes to a separate "Letters" tab. Keep this Sheet shared with
 *   the organizers only, and delete the Letters tab after the conference.
 * - Letters are held (Status = Pending review) until a guest is approved.
 */
const GOOGLE_CLIENT_ID = "1032498033369-a9q911pr1vq4pbmok2tb9fq7pu4jq83u.apps.googleusercontent.com";  // TODO: same OAuth Web client ID as googleClientId in js/config.js
const SITE_URL = "https://kode-monki.github.io/langtech-con-27/";   // where the site is hosted (end with a slash). Update if the site moves.
const ORGANIZER_EMAIL = "";   // TODO: where to notify the organizers of new guest requests
const MAIN_FIELDS = ["submittedAt","status","category","givenName","familyName","nameTag","email","country","role","team","teamOther",
  "invitedBy","whyAttend","arriveDate","arriveTime","arriveFlight","departDate","departTime","departFlight","usCitizen","fromAbroad","visa","lodging","canPickup","pickupSeats","pickupWhen","pickupPhone","inDirectory","showEmail","bio","signal","whatsapp","roommate","dietary","access","shirt","ecName","ecPhone","notes","decisionEmailSent","noPhoto"];
const LETTER_FIELDS = ["submittedAt","status","email","givenName","familyName","passportName","dob","passportNumber","citizenship",
  "passportExpiry","consulate","mailedOriginal","mailAddress","letterSent","letterSentOn"];

/** Run this ONCE from the editor (select it, click Run) and approve every permission, then redeploy a new version.
 *  Sign-in checks need the "connect to an external service" permission, which registration alone never asks for. */
function authorizeAll() {
  UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?id_token=test", { muteHttpExceptions: true });
  SpreadsheetApp.getActive(); MailApp.getRemainingDailyQuota(); LockService.getScriptLock(); CacheService.getScriptCache();
  Logger.log("Permissions OK. Now Deploy > Manage deployments > Edit > New version.");
}

/** Open the web app URL in a browser: if you see {"ok":true,...} the deployment is live and public. */
const CODE_VERSION = "2026-12-17-f";   // shown by the health check so you can tell which code is live
function doGet() { return json_({ ok: true, version: CODE_VERSION, service: "LangTech Con '27 registration", time: new Date().toISOString() }); }

/** Any crash becomes a JSON message the website can show (otherwise the browser just says "Failed to fetch"). */
function doPost(e) {
  try { return doPost_(e); }
  catch (err) { return json_({ error: "Server error: " + (err && err.message ? err.message : err) }); }
}
function doPost_(e) {
  const d = JSON.parse(e.postData.contents);
  if (d.action === "schedule") return publicSchedule_();          // public: published sessions only
  if (d.action === "ping") return json_({ ok: true, pong: true });
  // Read-only actions don't need the lock (and so never wait behind a write).
  if (d.action === "me") return account_(d);
  if (d.action === "adminPeople") return adminPeople_(d);
  if (d.action === "directory") return directory_(d);
  if (d.action === "adminSchedule") return adminSchedule_(d);
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (d.action === "update") return update_(d);
    if (d.action === "saveSession") return saveSession_(d);
    if (d.action === "deleteSession") return deleteSession_(d);
    if (d.action === "importSessions") return importSessions_(d);
    if (d.action === "setPublishedAll") return setPublishedAll_(d);
    const err = validate_(d); if (err) return out_("error: " + err);
    d.email = d.email.trim().toLowerCase();
    d.role = "Attendee";                 // organizers change this in the sheet (for example to "Speaker / presenter")
    d.status = d.category === "lt" ? "Confirmed" : "Pending review";
    const ss = SpreadsheetApp.getActive();
    const dupe = findRow_(ss, "Registrations", MAIN_FIELDS, "email", d.email);
    if (dupe) { MailApp.sendEmail({ to: d.email, name: "LangTech Con '27", subject: "LangTech Con '27: you're already registered", body: "We already have a registration for this email address. To see or change it, sign in with Google using this email address:\n" + SITE_URL + "account.html\n\nThe LangTech Con team" }); return out_("ok"); }
    append_(ss, "Registrations", MAIN_FIELDS, d);
    if (d.visa === "yes" || d.visa === "unsure") append_(ss, "Letters", LETTER_FIELDS, d);
    if (d.category === "lt") sendConfirmed_(d);
    else {
      sendMail_(d.email, "LangTech Con '27: request received",
        ["Hello " + d.givenName + ",", "Thank you for your interest in LangTech Con '27. The organizers will review your request and email you. Space is limited.", "Your registration is saved. You can sign in to see its status or change your details."],
        d, "If anything above is wrong, you can fix it after signing in, or reply to this email.");
      if (ORGANIZER_EMAIL) MailApp.sendEmail(ORGANIZER_EMAIL, "LangTech Con '27: new guest request from " + d.givenName + " " + d.familyName, d.country + "\nInvited by: " + d.invitedBy + "\nWhy: " + d.whyAttend + "\n\nReview it in the Registrations sheet.");
    }
    return out_("ok");
  } finally { lock.releaseLock(); }
}

function validate_(d) {
  const need = ["givenName","familyName","email","country","category","usCitizen","fromAbroad","lodging","consent"];
  for (const k of need) if (!d[k]) return "missing " + k;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return "bad email";
  if (d.category !== "lt" && d.category !== "guest") return "bad category";
  if (d.category === "guest" && !(d.invitedBy && d.whyAttend)) return "missing guest details";
  const needsVisaQ = d.usCitizen === "no" && d.fromAbroad === "yes";
  if (needsVisaQ && !d.visa) return "missing visa";
  if (!needsVisaQ) d.visa = "no";  // US citizens and people already in the US get no letter
  if (d.visa === "yes" || d.visa === "unsure") for (const k of ["passportName","dob","passportNumber","citizenship","passportExpiry"]) if (!d[k]) return "missing " + k;
  if (d.canPickup === "yes" && !d.pickupPhone) return "missing pickupPhone";
  const bad = directoryError_(d); if (bad) return bad;
  for (const k in d) if (typeof d[k] === "string" && d[k].length > 2000) return "too long";
  return "";
}

const LODGING_LABELS = { shared: "Happy to share a room", single: "Needs a room alone", local: "Local, staying at home", own: "Own arrangements elsewhere" };
function htmlEsc_(s) { return String(s === undefined || s === null ? "" : s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch])); }
function when_(date, time, flight) { return [date, time && "at " + time, flight && "(flight " + flight + ")"].filter(Boolean).join(" "); }

/** What we tell people we have on file. Passport details are deliberately not repeated in email. */
function regSummary_(d) {
  const abroad = d.usCitizen === "no" && d.fromAbroad === "yes", letter = abroad && (d.visa === "yes" || d.visa === "unsure");
  const rows = [
    ["Name", (d.givenName + " " + d.familyName).trim()], ["Name tag", d.nameTag], ["Email", d.email], ["Country you travel from", d.country],
    ["Joining as", d.category === "guest" ? "Guest (request under review)" : "Language technology team member"],
    ["Team", [d.team, d.teamOther].filter(Boolean).join(", ")],
    ["U.S. citizen", d.usCitizen === "yes" ? "Yes" : "No"],
    ["Traveling from outside the U.S.", d.fromAbroad === "yes" ? "Yes" : "No"],
    ["Visa", abroad ? ({ yes: "Needs a visa", esta: "Traveling with ESTA", no: "No visa needed", unsure: "Not sure" }[d.visa] || "") : ""],
    ["Letter of invitation", letter ? "Your passport details were received for your letter. They aren't repeated here." : ""],
    ["Arrival", when_(d.arriveDate, d.arriveTime, d.arriveFlight)], ["Departure", when_(d.departDate, d.departTime, d.departFlight)],
    ["Lodging", LODGING_LABELS[d.lodging] || d.lodging], ["Roommate request", d.roommate],
    ["Dietary needs", d.dietary], ["Accessibility needs", d.access], ["T-shirt size", d.shirt],
    ["Airport pickups", d.canPickup === "yes" ? "Offered" + (d.pickupWhen ? ": " + d.pickupWhen : "") + (d.pickupSeats ? ", up to " + d.pickupSeats + " passengers" : "") : ""],
    ["Photos", d.noPhoto === "yes" ? "Please don't photograph me (we'll let our photographers know)" : ""],
    ["Attendee directory", d.inDirectory === "yes" ? "Listed" + (d.showEmail === "yes" ? " (email shown)" : " (email hidden)") : "Not listed"],
    ["Emergency contact", [d.ecName, d.ecPhone].filter(Boolean).join(", ")], ["Notes", d.notes]
  ];
  return rows.filter(r => r[1]);
}

/** Sends one email with a plain-text and an HTML version. */
function sendMail_(to, subject, intro, d, closing) {
  const acct = SITE_URL + "account.html", rows = d ? regSummary_(d) : [];
  const text = [intro.join("\n\n")]
    .concat(rows.length ? ["Your registration", rows.map(r => r[0] + ": " + r[1]).join("\n")] : [])
    .concat(["Sign in with Google (use this same email address) to see or change your registration:\n" + acct, closing, "The LangTech Con team"]).join("\n\n");
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#1d2733;max-width:600px">' +
    intro.map(p => "<p>" + htmlEsc_(p) + "</p>").join("") +
    (rows.length ? '<h3 style="margin:18px 0 6px;color:#12355b">Your registration</h3><table style="border-collapse:collapse;width:100%">' +
      rows.map(r => '<tr><td style="padding:4px 12px 4px 0;color:#5d6b7a;vertical-align:top;white-space:nowrap">' + htmlEsc_(r[0]) + '</td><td style="padding:4px 0;border-bottom:1px solid #eee">' + htmlEsc_(r[1]) + "</td></tr>").join("") + "</table>" : "") +
    '<p style="margin:22px 0"><a href="' + acct + '" style="background:#f2b134;color:#241a00;font-weight:bold;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">Sign in to see or change your registration</a></p>' +
    '<p style="color:#5d6b7a;font-size:13px">Sign in with Google using this same email address. Or copy this link: ' + htmlEsc_(acct) + "</p>" +
    "<p>" + htmlEsc_(closing) + "</p><p>The LangTech Con team</p></div>";
  MailApp.sendEmail({ to: to, subject: subject, body: text, htmlBody: html, name: "LangTech Con '27" });
}

function sendConfirmed_(d) {
  const letter = d.usCitizen === "no" && d.fromAbroad === "yes" && (d.visa === "yes" || d.visa === "unsure");
  sendMail_(d.email, "LangTech Con '27: you're registered",
    ["Hello " + d.givenName + ",", "You're registered for LangTech Con '27 (September 12-18, 2027, Prince Conference Center, Grand Rapids, Michigan)."]
      .concat(letter ? ["We will email your letter of invitation within five business days. Please apply for your visa as soon as you receive it."] : [])
      .concat(["You can sign in any time to update your details, see the schedule, find the attendee links, and browse the attendee directory."]),
    d, "If anything above is wrong, you can fix it after signing in, or reply to this email.");
}

/** Menu action: after you set guests' Status to Confirmed or Declined, email them. */
function sendDecisionEmails() {
  const sh = SpreadsheetApp.getActive().getSheetByName("Registrations"), v = sh.getDataRange().getValues(), h = v[0];
  const c = n => h.indexOf(n);
  for (let i = 1; i < v.length; i++) {
    const st = v[i][c("status")], sent = v[i][c("decisionEmailSent")], cat = v[i][c("category")];
    if (cat !== "guest" || sent || (st !== "Confirmed" && st !== "Declined")) continue;
    const d = {}; h.forEach((k, j) => d[k] = cell_(v[i][j]));
    if (st === "Confirmed") sendConfirmed_(d);
    else MailApp.sendEmail({ to: d.email, subject: "LangTech Con '27: your request", name: "LangTech Con '27", body: "Hello " + d.givenName + ",\n\nThank you for your interest. Unfortunately we are not able to offer you a place this time.\n\nThe LangTech Con team" });
    sh.getRange(i + 1, c("decisionEmailSent") + 1).setValue(new Date());
  }
}
function onOpen() { SpreadsheetApp.getUi().createMenu("LangTech Con").addItem("Send decision emails", "sendDecisionEmails").addItem("Set up schedule tabs", "setupScheduleTabs").addToUi(); }

function out_(t) { return ContentService.createTextOutput(t); }
function findRow_(ss, name, fields, key, val) {
  const sh = ss.getSheetByName(name); if (!sh || sh.getLastRow() < 2) return null;
  const col = fields.indexOf(key) + 1, vals = sh.getRange(2, col, sh.getLastRow() - 1, 1).getValues();
  return vals.some(r => String(r[0]).toLowerCase() === val);
}
/** Adds any column that newer code expects (such as noPhoto) to the end of an existing tab's header row. */
function ensureHeaders_(sh, fields) {
  if (sh.getLastRow() === 0) { sh.appendRow(fields); return fields.slice(); }
  const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim());
  fields.forEach(f => { if (h.indexOf(f) < 0) { h.push(f); sh.getRange(1, h.length).setValue(f); } });
  return h;
}
function append_(ss, name, fields, d) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  const h = ensureHeaders_(sh, fields);
  sh.appendRow(h.map(f => d[f] === undefined ? "" : d[f]));
}

// ---------- Google sign-in: view/update own registration, attendee-only links ----------
const EDITABLE = ["inDirectory","showEmail","bio","signal","whatsapp","nameTag","country","arriveDate","arriveTime","arriveFlight","departDate","departTime","departFlight","lodging","roommate","dietary","access","shirt","canPickup","pickupSeats","pickupWhen","pickupPhone","ecName","ecPhone","notes","noPhoto"];
const EDITABLE_LETTER = ["passportName","dob","passportNumber","citizenship","passportExpiry","consulate","mailAddress"];
const LODGING = ["shared","single","local","own"];

/** Verifies a Google ID token with Google and returns the verified email, or "". */
function verifiedEmail_(idToken) {
  if (!idToken || !GOOGLE_CLIENT_ID) return "";
  const r = UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return "";
  const t = JSON.parse(r.getContentText());
  if (t.aud !== GOOGLE_CLIENT_ID || String(t.email_verified) !== "true" || Number(t.exp) * 1000 < Date.now()) return "";
  return String(t.email).toLowerCase();
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function cell_(v) { return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM-dd") : (v === null || v === undefined ? "" : String(v)); }
/** Returns {sh, headers, row (1-based) or 0, values:{}} for the row whose email matches. */
function rowFor_(name, email) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return { sh: sh, headers: [], row: 0, values: {} };
  const v = sh.getDataRange().getValues(), h = v[0], ec = h.indexOf("email");
  for (let i = 1; i < v.length; i++) if (String(v[i][ec]).toLowerCase() === email) {
    const o = {}; h.forEach((k, j) => o[k] = cell_(v[i][j])); return { sh: sh, headers: h, row: i + 1, values: o };
  }
  return { sh: sh, headers: h, row: 0, values: {} };
}

function account_(d) {
  const email = verifiedEmail_(d.idToken); if (!email) return json_({ error: "auth" });
  const reg = rowFor_("Registrations", email);
  if (!reg.row) return json_({ registration: null });
  delete reg.values.decisionEmailSent;
  const out = { registration: reg.values, isAdmin: isAdmin_(email), mySessions: mySessions_(email) };
  const L = rowFor_("Letters", email); if (L.row) out.letter = L.values;
  if (reg.values.status === "Confirmed") {            // attendee-only links live on the "Resources" tab (title, url, description)
    const rs = SpreadsheetApp.getActive().getSheetByName("Resources");
    out.resources = rs && rs.getLastRow() > 1 ? rs.getRange(2, 1, rs.getLastRow() - 1, 3).getValues().filter(r => r[0] && r[1]).map(r => ({ title: r[0], url: r[1], description: r[2] })) : [];
  }
  return json_(out);
}

function update_(d) {
  const email = verifiedEmail_(d.idToken); if (!email) return json_({ error: "auth" });
  const f = d.fields || {};
  const regSh = SpreadsheetApp.getActive().getSheetByName("Registrations"); if (regSh) ensureHeaders_(regSh, MAIN_FIELDS);
  const reg = rowFor_("Registrations", email);
  if (!reg.row) return json_({ error: "not registered" });
  if (reg.values.status === "Declined") return json_({ error: "not allowed" });
  for (const k in f) if (typeof f[k] !== "string" || f[k].length > 2000) return json_({ error: "bad value" });
  const bad = directoryError_(f); if (bad) return json_({ error: bad });
  if (f.lodging && LODGING.indexOf(f.lodging) < 0) return json_({ error: "bad lodging" });
  if (f.canPickup === "yes" && !(f.pickupPhone || reg.values.pickupPhone)) return json_({ error: "pickup needs a phone number" });
  EDITABLE.forEach(k => { if (k in f) reg.sh.getRange(reg.row, reg.headers.indexOf(k) + 1).setValue(f[k]); });
  const L = rowFor_("Letters", email);
  if (L.row) EDITABLE_LETTER.forEach(k => { if (k in f) L.sh.getRange(L.row, L.headers.indexOf(k) + 1).setValue(f[k]); });
  return json_({ ok: true });
}

// ---------- Organizer tools ----------
/** Admins: the Sheet's owner, the person who deployed this script, plus every address in the "Admins" tab (column A).
 *  (getOwner() is null for Sheets in a shared drive, so it is checked carefully.) */
function isAdmin_(email) {
  let owner = ""; try { const o = SpreadsheetApp.getActive().getOwner(); owner = o ? String(o.getEmail()).toLowerCase() : ""; } catch (e) {}
  let me = ""; try { me = String(Session.getEffectiveUser().getEmail()).toLowerCase(); } catch (e) {}
  if (email && (email === owner || email === me)) return true;
  const sh = SpreadsheetApp.getActive().getSheetByName("Admins");
  return !!sh && sh.getLastRow() > 0 && sh.getRange(1, 1, sh.getLastRow(), 1).getValues().some(r => String(r[0]).trim().toLowerCase() === email);
}

/** Returns each registrant's address and the fields used to filter lists. Never returns passport data. */
function adminPeople_(d) {
  const email = verifiedEmail_(d.idToken); if (!email) return json_({ error: "auth" });
  if (!isAdmin_(email)) return json_({ error: "not admin" });
  const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName("Registrations");
  if (!sh || sh.getLastRow() < 2) return json_({ people: [] });
  const letters = {}, ls = ss.getSheetByName("Letters");
  if (ls && ls.getLastRow() > 1) { const lv = ls.getDataRange().getValues(), lh = lv[0]; for (let i = 1; i < lv.length; i++) letters[String(lv[i][lh.indexOf("email")]).toLowerCase()] = String(lv[i][lh.indexOf("letterSent")]); }
  const v = sh.getDataRange().getValues(), h = v[0], keep = ["status","category","givenName","familyName","email","country","role","team","teamOther","fromAbroad","visa","lodging","canPickup","pickupWhen","noPhoto"];
  const people = v.slice(1).filter(r => r[h.indexOf("email")]).map(r => {
    const o = {}; keep.forEach(k => o[k] = cell_(r[h.indexOf(k)]));
    const em = o.email.toLowerCase(); o.hasLetter = em in letters; o.letterSent = !!letters[em] && letters[em].toLowerCase() !== "false";
    return o;
  });
  return json_({ people: people });
}

// ---------- Attendee directory ----------
const PHONE_RE = /^\+?[0-9 ()-]{6,20}$/;
function directoryError_(d) {
  if (d.bio && String(d.bio).length > 500) return "bio too long";
  for (const k of ["signal", "whatsapp"]) if (d[k] && !PHONE_RE.test(String(d[k]).trim())) return "bad " + k + " number";
  return "";
}

/** Directory: only for Confirmed registrants. Lists only people who opted in. Returns just the public fields. */
function directory_(d) {
  const email = verifiedEmail_(d.idToken); if (!email) return json_({ error: "auth" });
  const me = rowFor_("Registrations", email);
  if (!me.row || me.values.status !== "Confirmed") return json_({ error: "not confirmed" });
  const sh = SpreadsheetApp.getActive().getSheetByName("Registrations"), v = sh.getDataRange().getValues(), h = v[0];
  const g = (r, k) => cell_(r[h.indexOf(k)]);
  const people = v.slice(1).filter(r => g(r, "status") === "Confirmed" && g(r, "inDirectory") === "yes").map(r => ({
    name: g(r, "nameTag") || (g(r, "givenName") + " " + g(r, "familyName")).trim(),
    sort: g(r, "familyName").toLowerCase(),
    country: g(r, "country"),
    team: [g(r, "team"), g(r, "teamOther")].filter(Boolean).join(", "),
    bio: g(r, "bio"),
    email: g(r, "showEmail") === "yes" ? g(r, "email") : "",
    signal: g(r, "signal"), whatsapp: g(r, "whatsapp")
  })).sort((a, b) => a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0);
  people.forEach(p => delete p.sort);
  return json_({ people: people });
}

// ---------- Schedule: Rooms, Sessions, Speakers (and optional Days) tabs ----------
const SESSION_FIELDS = ["id","date","start","end","title","type","room","speakers","description","expected","published","updatedAt"];
const ROOM_FIELDS = ["name","capacity","location","equipment","notes"];
const SPEAKER_FIELDS = ["name","email","bio","confirmed"];
const DAY_FIELDS = ["date","label","note"];
const TYPES = ["session","plenary","break","meal","worship","free","outing","travel","other"];
const EVENT_TZ = "America/Detroit";
const TEXT_COLS = { Sessions: ["date","start","end","updatedAt"], Days: ["date"] };

function ensureTab_(name, fields) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(fields);
    (TEXT_COLS[name] || []).forEach(k => sh.getRange(1, fields.indexOf(k) + 1, sh.getMaxRows(), 1).setNumberFormat("@"));
    if (name === "Rooms") {   // placeholders from the planning doc: confirm with Prince
      sh.appendRow(["Great Hall", 125, "Prince Conference Center", "", "Placeholder: seats 125-180 for meetings. Confirm with Prince."]);
      sh.appendRow(["Medium room", 80, "Prince Conference Center", "", "Placeholder: about 1,800 sq ft, 80-120 seats. Confirm with Prince."]);
      sh.appendRow(["Breakout room 1", "", "Prince Conference Center", "", "Placeholder. Confirm with Prince."]);
    }
  }
  return sh;
}
function setupScheduleTabs() {
  ensureTab_("Rooms", ROOM_FIELDS); ensureTab_("Sessions", SESSION_FIELDS); ensureTab_("Speakers", SPEAKER_FIELDS);
  try { SpreadsheetApp.getUi().alert("Schedule tabs are ready: Rooms, Sessions, Speakers."); } catch (e) {}
}
function ymd_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM-dd");
  const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[0] : "";
}
function hm_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), "HH:mm");
  if (typeof v === "number" && v >= 0 && v < 1) { const mins = Math.round(v * 1440); return pad_(Math.floor(mins / 60)) + ":" + pad_(mins % 60); }
  const m = String(v || "").trim().match(/^(\d{1,2}):(\d{2})/); return m ? pad_(+m[1]) + ":" + m[2] : "";
}
function pad_(n) { return (n < 10 ? "0" : "") + n; }
/** Reads a tab into objects keyed by the given field names (by header), with dates and times normalized. */
function readTab_(name, fields) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues(), h = v[0].map(x => String(x).trim()), out = [];
  for (let i = 1; i < v.length; i++) {
    const o = { _row: i + 1 };
    fields.forEach(k => { const x = v[i][h.indexOf(k)]; o[k] = k === "date" ? ymd_(x) : (k === "start" || k === "end") ? hm_(x) : cell_(x); });
    if (fields.some(k => o[k] !== "")) out.push(o);
  }
  return out;
}
function stripRow_(o) { const r = {}; for (const k in o) if (k !== "_row") r[k] = o[k]; return r; }

function validateSession_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date || "")) return "bad date";
  if (!/^\d{2}:\d{2}$/.test(s.start || "") || !/^\d{2}:\d{2}$/.test(s.end || "")) return "bad time";
  if (s.end <= s.start) return "end must be after start";
  if (!s.title || String(s.title).length > 200) return "title required (max 200)";
  if (TYPES.indexOf(s.type) < 0) return "bad type";
  if (s.room) { const rooms = readTab_("Rooms", ROOM_FIELDS).map(r => r.name); if (rooms.indexOf(s.room) < 0) return "unknown room"; }
  for (const k of ["speakers","description"]) if (String(s[k] || "").length > 2000) return k + " too long";
  if (s.expected !== "" && s.expected !== undefined && !(Number(s.expected) >= 0)) return "bad expected number";
  if (s.published !== "yes" && s.published !== "no") return "bad published";
  return "";
}
function sessionRow_(s) { return SESSION_FIELDS.map(k => s[k] === undefined || s[k] === null ? "" : s[k]); }
/** Unique version stamp for a row: time plus a random suffix, so two saves in the same millisecond still differ. */
function stamp_() { return new Date().toISOString() + "~" + Utilities.getUuid().replace(/-/g, "").slice(0, 4); }
function schedChanged_() { CacheService.getScriptCache().remove("schedule"); }
function requireAdmin_(d) {
  const email = verifiedEmail_(d.idToken); if (!email) return { err: json_({ error: "auth" }) };
  if (!isAdmin_(email)) return { err: json_({ error: "not admin" }) };
  return { email: email };
}

function adminSchedule_(d) {
  const a = requireAdmin_(d); if (a.err) return a.err;
  setupScheduleTabs_quiet_();
  const registered = {}; readTab_("Registrations", MAIN_FIELDS).forEach(r => { if (r.status === "Confirmed") registered[r.email.toLowerCase()] = true; });
  const speakers = readTab_("Speakers", SPEAKER_FIELDS).map(s => { const o = stripRow_(s); o.registered = !!registered[s.email.toLowerCase()]; return o; });
  return json_({ rooms: readTab_("Rooms", ROOM_FIELDS).map(stripRow_), sessions: readTab_("Sessions", SESSION_FIELDS).map(stripRow_), speakers: speakers, types: TYPES });
}
function setupScheduleTabs_quiet_() { ensureTab_("Rooms", ROOM_FIELDS); ensureTab_("Sessions", SESSION_FIELDS); ensureTab_("Speakers", SPEAKER_FIELDS); }

/** Creates or updates one session. Updates must send the updatedAt they loaded; if the row changed since, nothing is saved. */
function saveSession_(d) {
  const a = requireAdmin_(d); if (a.err) return a.err;
  setupScheduleTabs_quiet_();
  const s = Object.assign({}, d.session || {});
  const err = validateSession_(s); if (err) return json_({ error: err });
  const sh = SpreadsheetApp.getActive().getSheetByName("Sessions");
  s.updatedAt = stamp_();
  if (s.id) {
    const cur = readTab_("Sessions", SESSION_FIELDS).filter(r => r.id === s.id)[0];
    if (!cur) return json_({ error: "not found" });
    if (cur.updatedAt !== (d.expectedUpdatedAt || "")) return json_({ error: "conflict", current: stripRow_(cur) });
    sh.getRange(cur._row, 1, 1, SESSION_FIELDS.length).setValues([sessionRow_(s)]);
  } else {
    s.id = "S-" + Utilities.getUuid().replace(/-/g, "").slice(0, 8);
    sh.appendRow(sessionRow_(s));
  }
  schedChanged_();
  return json_({ ok: true, session: s });
}
function deleteSession_(d) {
  const a = requireAdmin_(d); if (a.err) return a.err;
  const sh = SpreadsheetApp.getActive().getSheetByName("Sessions");
  const cur = readTab_("Sessions", SESSION_FIELDS).filter(r => r.id === d.id)[0];
  if (!cur) return json_({ error: "not found" });
  if (cur.updatedAt !== (d.expectedUpdatedAt || "")) return json_({ error: "conflict", current: stripRow_(cur) });
  sh.deleteRow(cur._row); schedChanged_();
  return json_({ ok: true });
}
/** One-time import of a draft schedule. Refuses if the Sessions tab already has rows. */
function importSessions_(d) {
  const a = requireAdmin_(d); if (a.err) return a.err;
  setupScheduleTabs_quiet_();
  if (readTab_("Sessions", SESSION_FIELDS).length) return json_({ error: "Sessions tab is not empty" });
  const list = d.sessions || []; if (!Array.isArray(list) || list.length > 300) return json_({ error: "bad import" });
  const rows = [];
  for (const s of list) {
    s.published = "no"; s.updatedAt = stamp_(); s.id = "S-" + Utilities.getUuid().replace(/-/g, "").slice(0, 8);
    const err = validateSession_(s); if (err) return json_({ error: "import: " + err + " in '" + s.title + "'" });
    rows.push(sessionRow_(s));
  }
  const sh = SpreadsheetApp.getActive().getSheetByName("Sessions");
  sh.getRange(2, 1, rows.length, SESSION_FIELDS.length).setValues(rows);
  schedChanged_();
  return json_({ ok: true, count: rows.length });
}
function setPublishedAll_(d) {
  const a = requireAdmin_(d); if (a.err) return a.err;
  const val = d.value === "yes" ? "yes" : "no", sh = SpreadsheetApp.getActive().getSheetByName("Sessions");
  const rows = readTab_("Sessions", SESSION_FIELDS);
  rows.forEach(r => { if (!d.date || r.date === d.date) { sh.getRange(r._row, SESSION_FIELDS.indexOf("published") + 1).setValue(val); sh.getRange(r._row, SESSION_FIELDS.length).setValue(stamp_()); } });
  schedChanged_();
  return json_({ ok: true });
}

/** Public feed: published sessions only, same shape as data/schedule.json. */
function publicSchedule_() {
  const cache = CacheService.getScriptCache(), hit = cache.get("schedule");
  if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  const names = {}; readTab_("Days", DAY_FIELDS).forEach(x => names[x.date] = x);
  const by = {};
  readTab_("Sessions", SESSION_FIELDS).filter(s => s.published === "yes" && s.date && s.start && s.end)
    .sort((a, b) => (a.date + a.start + a.end) < (b.date + b.start + b.end) ? -1 : 1)
    .forEach(s => (by[s.date] = by[s.date] || []).push({ start: s.start, end: s.end, title: s.title, type: s.type, notes: s.description, room: s.room, speakers: s.speakers }));
  const days = Object.keys(by).sort().map(date => ({
    date: date, label: (names[date] && names[date].label) || Utilities.formatDate(new Date(date + "T12:00:00Z"), "UTC", "EEEE"),
    note: (names[date] && names[date].note) || "", items: by[date] }));
  const body = JSON.stringify({ timezone: EVENT_TZ, source: "sheet", days: days });
  try { cache.put("schedule", body, 60); } catch (e) {}
  return ContentService.createTextOutput(body).setMimeType(ContentService.MimeType.JSON);
}

/** For speakers: their own published sessions, matched by the email in the Speakers tab. */
function mySessions_(email) {
  const sp = readTab_("Speakers", SPEAKER_FIELDS).filter(s => s.email.toLowerCase() === email)[0];
  if (!sp) return [];
  const me = sp.name.toLowerCase();
  return readTab_("Sessions", SESSION_FIELDS)
    .filter(s => s.published === "yes" && s.speakers.split(",").some(n => n.trim().toLowerCase() === me))
    .sort((a, b) => (a.date + a.start) < (b.date + b.start) ? -1 : 1)
    .map(s => ({ date: s.date, start: s.start, end: s.end, title: s.title, room: s.room }));
}

/** Keeps ids and updatedAt right when organizers edit the Sessions tab by hand. */
function onEdit(e) {
  const sh = e.range.getSheet(); if (sh.getName() !== "Sessions") return;
  const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], idc = h.indexOf("id") + 1, uc = h.indexOf("updatedAt") + 1, tc = h.indexOf("title") + 1;
  if (!idc || !uc) return;
  const first = Math.max(2, e.range.getRow()), last = e.range.getLastRow();
  for (let r = first; r <= last; r++) {
    if (sh.getRange(r, tc).getValue() === "" && sh.getRange(r, idc).getValue() === "") continue;
    if (sh.getRange(r, idc).getValue() === "") sh.getRange(r, idc).setValue("S-" + Utilities.getUuid().replace(/-/g, "").slice(0, 8));
    if (e.range.getColumn() > uc || e.range.getLastColumn() < uc) sh.getRange(r, uc).setValue(stamp_());
  }
  schedChanged_();
}
