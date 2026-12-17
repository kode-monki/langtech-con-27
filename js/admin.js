// Organizer tool: filter registrants and copy their email addresses.
// Only the address list and the fields needed for filtering are loaded. No passport data.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let people = [];
const sel = {};   // group -> Set of chosen values
const GROUPS = [
  ["status", "Status", p => [p.status]],
  ["category", "Joining as", p => [p.category === "lt" ? "LT team member" : "Guest"]],
  ["team", "Team", p => p.teams],
  ["role", "Role", p => [p.role]],
  ["lodging", "Lodging", p => [{ shared: "Shared room", single: "Own room", local: "Local, at home", own: "Own arrangements" }[p.lodging] || p.lodging]],
  ["travel", "Travel", p => [p.fromAbroad === "yes" ? "From outside the U.S." : "Already in the U.S."].concat(p.visa === "yes" || p.visa === "unsure" ? ["Needs a visa"] : [])],
  ["letter", "Letter of invitation", p => p.hasLetter ? [p.letterSent ? "Letter sent" : "Letter not sent yet"] : []],
  ["photo", "Photos", p => p.noPhoto === "yes" ? ["No photos"] : []],
  ["pickup", "Airport pickups", p => p.canPickup === "yes" ? ["Volunteer"].concat(p.pickupWhen.split(",").map(x => x.trim()).filter(Boolean)) : []],
];
const PRESETS = [
  ["Everyone confirmed", { status: ["Confirmed"] }],
  ["Guest requests to review", { status: ["Pending review"] }],
  ["Letters to send", { letter: ["Letter not sent yet"], status: ["Confirmed"] }],
  ["Need a visa", { travel: ["Needs a visa"] }],
  ["Airport volunteers", { pickup: ["Volunteer"] }],
  ["Local, staying at home", { lodging: ["Local, at home"] }],
  ["Sharing a room", { lodging: ["Shared room"] }],
  ["Speakers and presenters", { role: ["Speaker / presenter"] }],
];
const values = g => [...new Set(people.flatMap(p => g[2](p)).filter(Boolean))].sort();

function matches(p) { return GROUPS.every(g => !(sel[g[0]] && sel[g[0]].size) || g[2](p).some(v => sel[g[0]].has(v))); }

function drawFilters() {
  $("filters").innerHTML = GROUPS.map(g => {
    const vs = values(g); if (!vs.length) return "";
    return `<div class="card"><h3>${esc(g[1])}</h3>${vs.map(v => `<label class="opt"><input type="checkbox" data-g="${g[0]}" value="${esc(v)}"${sel[g[0]] && sel[g[0]].has(v) ? " checked" : ""}> ${esc(v)}</label>`).join("")}</div>`;
  }).join("");
}
function draw() {
  const list = people.filter(matches), sep = $("sep").value;
  $("count").textContent = list.length;
  const mails = list.map(p => p.email);
  $("out").value = sep === "named" ? list.map(p => `${p.name} <${p.email}>`).join(", ") : sep === "lines" ? mails.join("\n") : mails.join(sep);
  $("tbl").innerHTML = "<tr>" + ["Name", "Email", "Country", "Team", "Status"].map(h => `<th style="text-align:left;padding:.3rem .5rem;border-bottom:2px solid var(--line)">${h}</th>`).join("") + "</tr>" +
    list.map(p => "<tr>" + [p.name, p.email, p.country, p.teams.join(", "), p.status].map(v => `<td style="padding:.3rem .5rem;border-bottom:1px solid var(--line)">${esc(v)}</td>`).join("") + "</tr>").join("");
}
function setSel(obj) { Object.keys(sel).forEach(k => delete sel[k]); for (const k in obj) sel[k] = new Set(obj[k]); drawFilters(); draw(); }

$("filters").addEventListener("change", e => {
  const c = e.target; if (c.dataset.g === undefined) return;
  (sel[c.dataset.g] = sel[c.dataset.g] || new Set())[c.checked ? "add" : "delete"](c.value); draw();
});
$("sep").addEventListener("change", draw);
$("clear").addEventListener("click", () => setSel({}));
$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("out").value); } catch (e) { $("out").select(); document.execCommand("copy"); }
  $("copied").textContent = `Copied ${$("count").textContent} addresses.`; setTimeout(() => $("copied").textContent = "", 4000);
});
$("signOut").addEventListener("click", e => { e.preventDefault(); LTCAuth.signOut(); });

async function load() {
  $("who").textContent = LTCAuth.email();
  let j; try { j = await LTCAuth.api("adminPeople"); } catch (e) { $("err").textContent = e.message; $("err").classList.remove("hidden"); return; }
  $("denied").classList.toggle("hidden", j.error !== "not admin");
  if (j.error) return;
  people = j.people.map(p => ({ ...p, name: `${p.givenName} ${p.familyName}`.trim(), teams: (p.team + "," + p.teamOther).split(",").map(x => x.trim()).filter(Boolean), pickupWhen: p.pickupWhen || "" }));
  $("presets").innerHTML = PRESETS.map((p, i) => `<button data-i="${i}">${esc(p[0])}</button>`).join("");
  $("tool").classList.remove("hidden"); drawFilters(); draw();
}
$("presets").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setSel(PRESETS[b.dataset.i][1]); });

function show() {
  const configured = LTCAuth.configured(), t = LTCAuth.token();
  $("notConfigured").classList.toggle("hidden", !!configured);
  $("signedOut").classList.toggle("hidden", !configured || !!t);
  $("signedIn").classList.toggle("hidden", !configured || !t);
  if (configured && t) load();
  if (configured && !t) LTCAuth.renderButton($("gbtn"));
}
LTCAuth.onChange(show);
show();
