# LangTech Con '27

Website and installable app (PWA) for LangTech Con '27, Prince Conference Center, Grand Rapids, Michigan, September 12–18, 2027.

| Piece | Where |
|---|---|
| Website / app | `index.html`, `schedule.html`, `register.html`, `travel.html`, `manifest.webmanifest`, `sw.js` |
| Schedule data | `data/schedule.json` (edit here; times are Eastern) |
| Registration form | `register.html` + `js/register.js` → Google Apps Script (`apps-script/Code.gs`) |
| Letter of invitation | `letter/letter-template.html`, filled by `tools/merge_letters.py` |
| Settings | `js/config.js` |

No build step. Preview locally with `python3 -m http.server` and open http://localhost:8000. See `HOSTING.md` for publishing now (GitHub Pages) and moving to another host later.

## Registration backend
1. Create a Google Sheet owned by the organizers. Paste `apps-script/Code.gs` into Extensions > Apps Script.
2. Deploy as a web app (execute as you, access: anyone). Copy the `/exec` URL into `registrationEndpoint` in `js/config.js`.
3. Responses go to a *Registrations* tab. Passport details go to a separate *Letters* tab. Share the Sheet with organizers only.

Only people who are not U.S. citizens and are traveling from outside the United States are asked about visas, and only those who need a visa (or are unsure) get a letter.

## Google sign-in
The website and schedule are public. Signing in with Google is required to update a registration and to see attendee-only links (Slack etc.). Registering itself does not need a sign-in.
1. In Google Cloud Console create an OAuth client ID of type *Web application*. Add your site's address (for example the GitHub Pages URL) and `http://localhost:8000` as *Authorized JavaScript origins*.
2. Put the client ID in `googleClientId` in `js/config.js` **and** in `GOOGLE_CLIENT_ID` at the top of `apps-script/Code.gs`, then redeploy the Apps Script (Deploy > Manage deployments > new version).
3. Add a *Resources* tab to the Sheet with columns `title, url, description` (row 1 is the header). Put the Slack invite link there. Only *Confirmed* registrants see it, and the link is never in the public site files.
4. People sign in with the Google account whose email matches the one they registered with.

## Schedule: Rooms, Sessions, Speakers
The schedule lives in three tabs of the registration Sheet (created automatically the first time an organizer opens the board, or from the menu *LangTech Con > Set up schedule tabs*):
- **Rooms:** `name, capacity, location, equipment, notes`. Placeholder rooms are added. Replace them with the real Prince rooms.
- **Sessions:** `id, date, start, end, title, type, room, speakers, description, expected, published, updatedAt`. Normally you don't type in this tab, the board does, but you can. `id` and `updatedAt` fill themselves in.
- **Speakers:** `name, email, bio, confirmed` (put `yes` when confirmed). Speaker names in a session must match the Speakers tab. Matching the email to a confirmed registration shows whether they have registered, and lets speakers see their own sessions under My account.
- **Days** (optional): `date, label, note` for a note shown at the top of a day.

**Schedule board** (`admin-schedule.html`, organizers only): drag a session to move it between rooms and times, drag its bottom edge to change the length, click to edit, *Add session* for new ones, *Undo last move*. It warns about double-booked rooms, speakers in two places, rooms too small for the expected attendance, sessions with no room or speaker, and speakers who haven't confirmed or registered. If two organizers change the same session, the second save is refused with a message instead of overwriting. *Import draft schedule* loads `data/schedule.json` into an empty Sessions tab (unpublished).

**Public schedule:** only rows with `published = yes` appear on the public Schedule page, which reads them live from the Sheet (cached for a minute), keeps a copy for offline use, and falls back to `data/schedule.json` while nothing is published.

## Attendee directory
`directory.html` lists attendees who opted in on the registration form (or later under My account). It needs a Google sign-in and a *Confirmed* registration, so it is never public. Listed people show name (or name-tag name), organization, country and team, plus an optional bio, email, Signal and WhatsApp number that they choose to share. Nothing else (passport details, lodging, pickup phone, emergency contact) is ever returned by the directory.

## Organizer email lists
Organizers open `admin.html` (linked from My account for admins), sign in with Google, and pick a quick list (confirmed, guest requests to review, letters still to send, airport volunteers, local people, and so on) or combine filters by team, role, lodging, travel and status. The page shows the count and a block of addresses to copy into Outlook, Gmail or any email client (paste into Bcc). No email is sent from the site, and no passport data is loaded on that page.
Admins are the owner of the Google Sheet plus every address in column A of an **Admins** tab you add. To mark a letter sent, put `yes` in the `letterSent` column of the Letters tab.

## Privacy policy and terms
`privacy.html` and `terms.html` are linked from every page footer and from the registration consent box. They are written from what the site actually does, but they are a **draft**: yellow `[bracketed]` items still need decisions (host organization, retention dates, fees and refunds, code of conduct, governing law), and SIL's legal or compliance people should review them before you publish. Use the privacy page address as the "Privacy policy link" on the Google Cloud consent screen.

## Roles
Everyone registers as **Attendee**. To make someone a speaker, team lead or organizer, change the `role` column in the Registrations tab to `Speaker / presenter`, `Team lead` or `Staff / organizer`. The organizer email lists can filter by role, and the letter template uses it.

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
