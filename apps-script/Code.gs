/**
 * LangTech Con '27 registration backend (Google Apps Script).
 * Deploy: Extensions > Apps Script in a Google Sheet owned by the organizers,
 * paste this file, Deploy > New deployment > Web app,
 * Execute as: Me, Who has access: Anyone. Put the /exec URL in js/config.js.
 *
 * Passport data goes to a separate "Letters" tab. Keep this Sheet shared with
 * the organizers only, and delete the Letters tab after the conference.
 */
const MAIN_FIELDS = ["submittedAt","givenName","familyName","nameTag","email","org","country","role","team","teamOther",
  "arrive","depart","visa","lodging","roommate","dietary","access","shirt","ecName","ecPhone","notes"];
const LETTER_FIELDS = ["submittedAt","email","givenName","familyName","passportName","dob","passportNumber","citizenship",
  "passportExpiry","consulate","mailedOriginal","mailAddress","letterSent","letterSentOn","notes"];

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  const ss = SpreadsheetApp.getActive();
  append_(ss, "Registrations", MAIN_FIELDS, d);
  if (d.visa === "yes" || d.visa === "unsure") append_(ss, "Letters", LETTER_FIELDS, d);
  MailApp.sendEmail({
    to: d.email,
    subject: "LangTech Con '27: registration received",
    body: "Hello " + d.givenName + ",\n\nThank you for registering for LangTech Con '27 (September 12-18, 2027, Prince Conference Center, Grand Rapids, Michigan).\n" +
      (d.visa === "yes" || d.visa === "unsure" ? "\nWe will email your letter of invitation within five business days. Please apply for your visa as soon as you receive it.\n" : "") +
      "\nIf anything above is wrong, reply to this email.\n\nThe LangTech Con team"
  });
  return ContentService.createTextOutput("ok");
}

function append_(ss, name, fields, d) {
  let sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) sh.appendRow(fields);
  sh.appendRow(fields.map(f => d[f] === undefined ? "" : d[f]));
}
