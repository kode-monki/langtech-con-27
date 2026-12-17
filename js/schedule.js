const KEY = "ltc27-agenda";
const mine = new Set(JSON.parse(localStorage.getItem(KEY) || "[]"));
const fmt = t => { let [h, m] = t.split(":").map(Number); const ap = h >= 12 ? "PM" : "AM"; h = h % 12 || 12; return `${h}:${String(m).padStart(2, "0")} ${ap}`; };
const tabs = document.getElementById("tabs"), out = document.getElementById("day"), only = document.getElementById("onlyMine");
let data, current = 0;
const esc = s => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function nowET() { // current Eastern date and HH:MM
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: data.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
function render() {
  const d = data.days[current], n = nowET();
  tabs.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-selected", i === current));
  const items = d.items.map((it, i) => ({ ...it, id: d.date + "#" + i })).filter(it => !only.checked || mine.has(it.id));
  const note = d.note ? `<p class="hint">${esc(d.note)}</p>` : "";
  out.innerHTML = note + (items.length ? items.map(it => {
    const live = n.date === d.date && n.time >= it.start && n.time < it.end;
    return `<div class="row ${it.type}${live ? " now" : ""}"><div class="t">${fmt(it.start)}<br>${fmt(it.end)}</div><div><strong>${esc(it.title)}</strong>${live ? " <em>(now)</em>" : ""}${[it.room, it.speakers].filter(Boolean).length ? `<div class="n">${esc([it.room, it.speakers].filter(Boolean).join(" · "))}</div>` : ""}${it.notes ? `<div class="n">${esc(it.notes)}</div>` : ""}</div><button class="star" aria-label="Add ${esc(it.title)} to my agenda" aria-pressed="${mine.has(it.id)}" data-id="${it.id}">${mine.has(it.id) ? "★" : "☆"}</button></div>`;
  }).join("") : "<p>Nothing starred for this day yet.</p>");
}
out.addEventListener("click", e => {
  const b = e.target.closest(".star"); if (!b) return;
  const id = b.dataset.id; mine.has(id) ? mine.delete(id) : mine.add(id);
  localStorage.setItem(KEY, JSON.stringify([...mine])); render();
});
only.addEventListener("change", render);
async function getSchedule() {
  if (LTC.registrationEndpoint) {
    try {   // live feed from the organizers' Sheet: published sessions only
      const r = await fetch(LTC.registrationEndpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "schedule" }) });
      const j = await r.json();
      if (!Array.isArray(j.days)) throw new Error("unexpected response");                 // error from the service: treat like offline
      if (j.days.length) { localStorage.setItem("ltc27-sched", JSON.stringify(j)); return j; }   // else nothing published yet: show the draft below
    } catch (e) { const c = localStorage.getItem("ltc27-sched"); if (c) return JSON.parse(c); }   // offline: last copy we saw
  }
  return (await fetch("data/schedule.json")).json();                                          // nothing published yet: the draft
}
getSchedule().then(j => {
  data = j;
  const today = nowET().date, idx = data.days.findIndex(d => d.date === today);
  current = idx >= 0 ? idx : 0;
  data.days.forEach((d, i) => {
    const b = document.createElement("button"); b.role = "tab";
    const dt = new Date(d.date + "T12:00:00");
    b.textContent = `${d.label.slice(0, 3)} ${dt.getMonth() + 1}/${dt.getDate()}`;
    b.onclick = () => { current = i; render(); }; tabs.appendChild(b);
  });
  render(); setInterval(render, 60000);
});
