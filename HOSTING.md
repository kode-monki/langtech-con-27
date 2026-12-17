# Hosting LangTech Con '27

The site is plain static files. There is no build step, no server code and no framework, so any static host will do.

**Files to publish** (everything else in the repo is for organizers):
`*.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/`, `data/`, `icons/`

**Do not publish:** `apps-script/` (it goes into Google Apps Script instead), `tools/`, `letter/`, `.github/`.

## Right now: GitHub Pages
`.github/workflows/pages.yml` publishes the site files whenever `main` changes. One-time setup in GitHub: **Settings > Pages > Build and deployment > Source: GitHub Actions**. The site appears at `https://kode-monki.github.io/langtech-con-27/`. (GitHub Pages on a private repository needs a paid GitHub plan. If that isn't available, make the repo public once nothing sensitive is in it, or use another host.)

## Moving to another host later
1. Copy the files listed above to the new host. All links are relative, so it works at the root of a domain or in a sub-folder.
2. Serve it over **HTTPS** (needed for sign-in and for installing it as an app).
3. In the Google Cloud Console, add the new address under the OAuth client's **Authorized JavaScript origins**. Google sign-in stops working on any address not on that list.
4. Nothing in the site needs changing, because the Apps Script web app address and the Google client ID are in `js/config.js` and don't depend on where the site is hosted.
5. Visitors who installed the app may need to reload once to pick up the new address.

Settings that depend on the host: only the Google sign-in origin (step 3) and, if you want a friendly address, a DNS record.
