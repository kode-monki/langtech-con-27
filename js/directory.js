// Attendee directory: visible only to signed-in, confirmed attendees.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const digits = s => String(s || "").replace(/\D/g, "");
let people = [];

function card(p) {
  const links = [];
  if (p.email) links.push(`<a href="mailto:${esc(encodeURI(p.email))}">Email</a>`);
  if (digits(p.whatsapp).length >= 6) links.push(`<a href="https://wa.me/${digits(p.whatsapp)}" rel="noopener">WhatsApp ${esc(p.whatsapp)}</a>`);
  if (digits(p.signal).length >= 6) links.push(`<a href="https://signal.me/#p/+${digits(p.signal)}" rel="noopener">Signal ${esc(p.signal)}</a>`);
  return `<div class="card"><h3>${esc(p.name)}</h3>
  <p class="hint">${esc([p.org, p.country].filter(Boolean).join(" · "))}${p.team ? `<br>${esc(p.team)}` : ""}</p>
  ${p.bio ? `<p>${esc(p.bio)}</p>` : ""}
  ${links.length ? `<p>${links.join(" · ")}</p>` : ""}</div>`;
}
function draw() {
  const q = $("q").value.trim().toLowerCase(), team = $("teamSel").value;
  const list = people.filter(p => (!team || p.teams.includes(team)) && (!q || [p.name, p.org, p.country, p.team, p.bio].join(" ").toLowerCase().includes(q)));
  $("count").textContent = list.length;
  $("cards").innerHTML = list.map(card).join("");
}
async function load() {
  $("who").textContent = LTCAuth.email();
  let j; try { j = await LTCAuth.api("directory"); } catch (e) { $("err").textContent = e.message; $("err").classList.remove("hidden"); return; }
  $("denied").classList.toggle("hidden", j.error !== "not confirmed");
  if (j.error) return;
  people = j.people.map(p => ({ ...p, teams: String(p.team || "").split(",").map(x => x.trim()).filter(Boolean) }));
  const teams = [...new Set(people.flatMap(p => p.teams))].sort();
  $("teamSel").innerHTML = '<option value="">All teams</option>' + teams.map(t => `<option>${esc(t)}</option>`).join("");
  $("tool").classList.remove("hidden"); draw();
}
$("q").addEventListener("input", draw); $("teamSel").addEventListener("change", draw);
$("signOut").addEventListener("click", e => { e.preventDefault(); LTCAuth.signOut(); });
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
