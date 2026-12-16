#!/usr/bin/env python3
"""Fill letter/letter-template.html from a registration export (CSV).

Usage:  python3 tools/merge_letters.py registrations.csv [outdir]
CSV columns are the form field names (givenName, passportName, dob, ...).
Only rows where visa is 'yes' or 'unsure' get a letter, plus any row
with sendLetter=yes. Open each HTML in a browser and Print > Save as PDF.
Log what you sent in the tracking sheet. Delete the passport data afterwards.
"""
import csv, datetime, html, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
HOST_ORG = "SIL Global"
COSTS = ("The attendee's registration, lodging and meals during the conference are paid by: "
         "[TODO: confirm with Chris]. Travel to and from the United States is paid by: [TODO].")
PURPOSES = {
    "Speaker / presenter": "{g} will present at the conference.",
    "Team lead": "{g} will lead a team meeting and take part in the conference program.",
    "Staff / organizer": "{g} will help organize and take part in the conference.",
}

def e(s): return html.escape((s or "").strip())

def render(tpl, r):
    g = e(r.get("givenName"))
    try:
        dob = datetime.date.fromisoformat(r["dob"]).strftime("%B %-d, %Y")
    except Exception:
        dob = e(r.get("dob"))
    cons = f" in {e(r['consulate'])}" if r.get("consulate") else ""
    role = r.get("role") or "Attendee"
    vals = {
        "LETTER_DATE": datetime.date.today().strftime("%B %-d, %Y"),
        "CONSULATE_LINE": cons, "HOST_ORG": HOST_ORG,
        "PASSPORT_NAME": e(r.get("passportName")), "DOB": dob,
        "PASSPORT_NUMBER": e(r.get("passportNumber")), "CITIZENSHIP": e(r.get("citizenship")),
        "ROLE": e(role), "ORG": e(r.get("org")), "GIVEN_NAME": g,
        "HOME_COUNTRY": e(r.get("citizenship") or r.get("country")),
        "PURPOSE_SENTENCE": PURPOSES.get(role, "{g} will attend the conference sessions and meetings.").format(g=g),
        "COSTS_SENTENCE": COSTS,
    }
    return re.sub(r"\{\{([A-Z_]+)\}\}", lambda m: vals.get(m.group(1), m.group(0)), tpl)

def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "letters-out"); out.mkdir(exist_ok=True)
    tpl = (ROOT / "letter" / "letter-template.html").read_text()
    sig = ROOT / "letter" / "signature-chris-hirt.png"
    n = 0
    with open(sys.argv[1], newline="", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            if r.get("visa") not in ("yes", "unsure") and r.get("sendLetter") != "yes": continue
            if (r.get("status") or "").lower().startswith(("pending", "declined")): print(f"SKIP {r.get('email')}: status {r['status']}"); continue
            missing = [k for k in ("passportName", "dob", "passportNumber", "citizenship") if not (r.get(k) or "").strip()]
            if missing: print(f"SKIP {r.get('email')}: missing {', '.join(missing)}"); continue
            name = re.sub(r"[^A-Za-z0-9]+", "_", r["passportName"]).strip("_")
            (out / f"invitation_{name}.html").write_text(render(tpl, r)); n += 1
    if sig.exists():
        (out / sig.name).write_bytes(sig.read_bytes())
    else:
        print("Note: letter/signature-chris-hirt.png not found. Letters will have no signature image.")
    print(f"Wrote {n} letter(s) to {out}/")

if __name__ == "__main__": main()
