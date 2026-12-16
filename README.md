# LangTech Con '27

Website and installable app (PWA) for LangTech Con '27, Prince Conference Center, Grand Rapids, Michigan, September 12–18, 2027.

| Piece | Where |
|---|---|
| Website / app | `index.html`, `schedule.html`, `register.html`, `travel.html`, `manifest.webmanifest`, `sw.js` |
| Schedule data | `data/schedule.json` (edit here; times are Eastern) |
| Registration form | `register.html` + `js/register.js` → Google Apps Script (`apps-script/Code.gs`) |
| Letter of invitation | `letter/letter-template.html`, filled by `tools/merge_letters.py` |
| Settings | `js/config.js` |

No build step. Preview locally with `python3 -m http.server` and open http://localhost:8000. Host on any static host (GitHub Pages works).

## Registration backend
1. Create a Google Sheet owned by the organizers. Paste `apps-script/Code.gs` into Extensions > Apps Script.
2. Deploy as a web app (execute as you, access: anyone). Copy the `/exec` URL into `registrationEndpoint` in `js/config.js`.
3. Responses go to a *Registrations* tab. Passport details go to a separate *Letters* tab. Share the Sheet with organizers only.

Only people who are not U.S. citizens and are traveling from outside the United States are asked about visas, and only those who need a visa (or are unsure) get a letter.

## Two kinds of registrant
LT team members are *Confirmed* immediately. Guests are *Pending review*: set Status to Confirmed or Declined in the sheet, then use the **LangTech Con > Send decision emails** menu. Letters are held for pending guests.

## Letters
1. Put Chris's signature at `letter/signature-chris-hirt.png` (transparent PNG; it is git-ignored on purpose).
2. Fill in the yellow items in the template once (letterhead, Chris's title and contact, the "who pays" sentence in `tools/merge_letters.py`).
3. Export the Registrations and Letters data to CSV, then run `python3 tools/merge_letters.py registrations.csv`. Print each letter to PDF.

## Privacy
Passport data is for letters only. Delete the *Letters* tab and any CSV exports after the conference (late September 2027).

## Open items
See the TODO markers in `js/config.js`, `letter/letter-template.html` and `tools/merge_letters.py`.
