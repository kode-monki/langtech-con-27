// Organizer schedule board: drag sessions between rooms and times. The Sheet is the source of truth.
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const PX = 1.0, SNAP = 5, ROOMLESS = "";                 // pixels per minute, snap in minutes
let rooms = [], sessions = [], speakers = [], types = [], day = null, undo = [];

const mins = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const hm = n => String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
const snap = n => Math.round(n / SNAP) * SNAP;
const days = () => [...new Set(sessions.map(s => s.date))].sort();
const label = d => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "numeric", day: "numeric" });
const names = s => String(s.speakers || "").split(",").map(x => x.trim()).filter(Boolean);

function toast(msg, ok) { const t = $("toast"); t.textContent = msg; t.className = ok ? "ok" : ""; t.classList.remove("hidden"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add("hidden"), ok ? 2500 : 8000); }

// ---- problems: what the "Check schedule" step looks for ----
function problems(list) {
  const out = {}, add = (s, m) => (out[s.id] = out[s.id] || []).push(m);
  const cap = Object.fromEntries(rooms.map(r => [r.name, parseInt(r.capacity, 10)]));
  const sp = Object.fromEntries(speakers.map(x => [x.name.toLowerCase(), x]));
  const overlap = (a, b) => a.date === b.date && mins(a.start) < mins(b.end) && mins(b.start) < mins(a.end);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (!overlap(a, b)) continue;
    if (a.room && a.room === b.room) { add(a, `${a.room} is also booked for "${b.title}"`); add(b, `${b.room} is also booked for "${a.title}"`); }
    const shared = names(a).filter(n => names(b).some(m => m.toLowerCase() === n.toLowerCase()));
    shared.forEach(n => { add(a, `${n} is also in "${b.title}"`); add(b, `${n} is also in "${a.title}"`); });
  }
  list.forEach(s => {
    const teaching = s.type === "session" || s.type === "plenary";
    if (teaching && !s.room) add(s, "No room assigned");
    if (teaching && !names(s).length) add(s, "No speaker assigned");
    if (s.room && s.expected && cap[s.room] && Number(s.expected) > cap[s.room]) add(s, `Expects ${s.expected}, but ${s.room} holds ${cap[s.room]}`);
    names(s).forEach(n => { const x = sp[n.toLowerCase()];
      if (!x) add(s, `${n} is not in the Speakers tab`);
      else { if (x.confirmed !== "yes") add(s, `${n} has not confirmed`); if (x.email && !x.registered) add(s, `${n} has not registered or is not confirmed`); } });
  });
  return out;
}

// ---- board ----
function lanes(items) {           // side-by-side lanes for overlapping sessions in one column
  const sorted = [...items].sort((a, b) => mins(a.start) - mins(b.start) || mins(b.end) - mins(a.end)), ends = [];
  sorted.forEach(s => { let k = ends.findIndex(e => e <= mins(s.start)); if (k < 0) { k = ends.length; ends.push(0); } ends[k] = mins(s.end); s._lane = k; });
  sorted.forEach(s => s._lanes = Math.max(1, ...sorted.filter(o => mins(o.start) < mins(s.end) && mins(s.start) < mins(o.end)).map(o => o._lane + 1)));
}
function draw() {
  if (!day || !days().includes(day)) day = days()[0] || null;
  $("dayTabs").innerHTML = days().map(d => `<button role="tab" aria-selected="${d === day}" data-d="${d}">${label(d)}</button>`).join("");
  const list = sessions.filter(s => s.date === day), prob = problems(sessions);
  const lo = Math.min(420, ...list.map(s => Math.floor(mins(s.start) / 60) * 60)), hi = Math.max(1260, ...list.map(s => Math.ceil(mins(s.end) / 60) * 60));
  const cols = [...rooms.map(r => ({ key: r.name, head: r.name, sub: r.capacity ? `seats ${r.capacity}` : "" })), { key: ROOMLESS, head: "Whole group / no room", sub: "" }];
  const H = (hi - lo) * PX;
  let html = `<div class="bhead" style="grid-column:1;grid-row:1">Time</div>` + cols.map((c, i) => `<div class="bhead" style="grid-column:${i + 2};grid-row:1">${esc(c.head)}<small>${esc(c.sub)}</small></div>`).join("");
  html += `<div class="gutter" style="grid-column:1;grid-row:2;height:${H}px;width:60px">` + Array.from({ length: (hi - lo) / 60 + 1 }, (_, i) => `<span style="top:${i * 60 * PX}px">${hm(lo + i * 60)}</span>`).join("") + "</div>";
  cols.forEach((c, i) => {
    const items = list.filter(s => (s.room || ROOMLESS) === c.key); lanes(items);
    html += `<div class="col" data-room="${esc(c.key)}" style="grid-column:${i + 2};grid-row:2;height:${H}px">` + items.map(s => {
      const w = 100 / s._lanes, bad = prob[s.id];
      return `<div class="sess ${esc(s.type)}${s.published === "yes" ? "" : " draft"}${bad ? " bad" : ""}" data-id="${esc(s.id)}" title="${esc((bad || []).join("\n"))}" style="top:${(mins(s.start) - lo) * PX}px;height:${Math.max(14, (mins(s.end) - mins(s.start)) * PX) - 1}px;left:${s._lane * w}%;width:calc(${w}% - 2px)">
      <strong>${esc(s.title)}</strong> <span class="tm">${s.start}–${s.end}</span>${bad ? " ⚠" : ""}${s.speakers ? `<div class="tm">${esc(s.speakers)}</div>` : ""}<div class="rs" data-resize="1"></div></div>`;
    }).join("") + "</div>";
  });
  const b = $("board"); b.style.gridTemplateColumns = `60px repeat(${cols.length}, minmax(190px, 1fr))`; b.innerHTML = html; b.dataset.lo = lo;
  const dp = list.flatMap(s => (prob[s.id] || []).map(m => `<li><strong>${esc(s.title)}</strong> (${s.start}): ${esc(m)}</li>`));
  $("problems").classList.toggle("hidden", !dp.length);
  $("problems").innerHTML = dp.length ? `<strong>${dp.length} thing${dp.length > 1 ? "s" : ""} to check on this day</strong><ul>${dp.join("")}</ul>` : "";
  $("undo").disabled = !undo.length;
  $("import").hidden = sessions.length > 0;
}

// ---- saving ----
async function save(s, expected) { return LTCAuth.api("saveSession", { session: s, expectedUpdatedAt: expected }); }
function replace(s) { const i = sessions.findIndex(x => x.id === s.id); i < 0 ? sessions.push(s) : (sessions[i] = s); }
async function persist(next, prev, record) {
  replace(next); draw();                                  // optimistic
  let j; try { j = await save(next, prev.updatedAt); } catch (e) { replace(prev); draw(); return toast(e.message, false); }
  if (j.error === "conflict") { toast("Someone else changed that session first. The board was refreshed. Please try again.", false); return load(); }
  if (j.error) { replace(prev); draw(); return toast("Couldn't save: " + j.error, false); }
  replace(j.session); if (record) { undo.push({ id: j.session.id, prev }); if (undo.length > 30) undo.shift(); } draw(); return j.session;
}

// ---- drag to move / resize ----
const board = $("board");
board.addEventListener("pointerdown", e => {
  const el = e.target.closest(".sess"); if (!el || e.button > 0) return;
  const s = sessions.find(x => x.id === el.dataset.id), resize = !!e.target.dataset.resize;
  const wrap = board.parentElement, st = { x: e.clientX, y: e.clientY, sy: wrap.scrollTop, moved: false }, lo = +board.dataset.lo, dur = mins(s.end) - mins(s.start);
  el.setPointerCapture(e.pointerId); el.classList.add("drag");
  const cols = [...board.querySelectorAll(".col")];
  const colAt = x => cols.find(c => { const r = c.getBoundingClientRect(); return x >= r.left && x < r.right; });
  let target = null;
  const move = ev => {
    const wr = wrap.getBoundingClientRect();   // scroll the board when dragging near its top or bottom edge
    if (ev.clientY > wr.bottom - 40) wrap.scrollTop += 14; else if (ev.clientY < wr.top + 40) wrap.scrollTop -= 14;
    const dx = ev.clientX - st.x, dy = ev.clientY - st.y + (wrap.scrollTop - st.sy); if (Math.abs(dx) + Math.abs(dy) > 4) st.moved = true; if (!st.moved) return;
    if (resize) { const end = Math.max(mins(s.start) + SNAP, snap(mins(s.end) + dy / PX)); el.style.height = (end - mins(s.start)) * PX - 1 + "px"; target = { start: s.start, end: hm(Math.min(end, 1439)), room: s.room }; return; }
    const start = Math.min(1439 - dur, Math.max(0, snap(mins(s.start) + dy / PX))), c = colAt(ev.clientX);
    el.style.transform = `translate(${dx}px, ${(start - mins(s.start)) * PX}px)`;
    target = { start: hm(start), end: hm(start + dur), room: c ? c.dataset.room : s.room };
  };
  const up = ev => {
    el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.releasePointerCapture(ev.pointerId); el.classList.remove("drag"); el.style.transform = "";
    if (!st.moved || !target) return openEdit(s);
    if (target.start === s.start && target.end === s.end && target.room === s.room) return draw();
    persist({ ...s, ...target }, s, true);
  };
  el.addEventListener("pointermove", move); el.addEventListener("pointerup", up);
});
$("undo").addEventListener("click", async () => {
  const u = undo.pop(); if (!u) return; const cur = sessions.find(x => x.id === u.id);
  if (!cur) return draw(); await persist({ ...cur, start: u.prev.start, end: u.prev.end, room: u.prev.room, date: u.prev.date }, cur, false); toast("Undone.", true);
});

// ---- edit dialog ----
let editing = null;
function openEdit(s) {
  editing = s || { id: "", date: day || "2027-09-13", start: "09:00", end: "09:50", title: "", type: "session", room: "", speakers: "", description: "", expected: "", published: "no", updatedAt: "" };
  $("dlgTitle").textContent = s ? "Edit session" : "Add session";
  $("sType").innerHTML = types.map(t => `<option${t === editing.type ? " selected" : ""}>${t}</option>`).join("");
  $("sRoom").innerHTML = `<option value="">(none / whole group)</option>` + rooms.map(r => `<option${r.name === editing.room ? " selected" : ""}>${esc(r.name)}</option>`).join("");
  $("spk").innerHTML = speakers.map(x => `<option value="${esc(x.name)}">`).join("");
  $("sTitle").value = editing.title; $("sDate").value = editing.date; $("sStart").value = editing.start; $("sEnd").value = editing.end;
  $("sSpeakers").value = editing.speakers; $("sDesc").value = editing.description; $("sExpected").value = editing.expected; $("sPub").checked = editing.published === "yes";
  $("sDelete").classList.toggle("hidden", !s); $("dlgErr").textContent = ""; $("dlg").showModal();
}
$("sCancel").addEventListener("click", () => $("dlg").close());
$("sf").addEventListener("submit", async e => {
  e.preventDefault();
  const next = { ...editing, title: $("sTitle").value.trim(), type: $("sType").value, room: $("sRoom").value, date: $("sDate").value, start: $("sStart").value, end: $("sEnd").value,
    speakers: $("sSpeakers").value.trim(), description: $("sDesc").value.trim(), expected: $("sExpected").value, published: $("sPub").checked ? "yes" : "no" };
  if (next.end <= next.start) { $("dlgErr").textContent = "The end time must be after the start time."; return; }
  $("dlg").close();
  if (editing.id) { await persist(next, editing, false); }
  else { let j; try { j = await save(next, ""); } catch (er) { return toast(er.message, false); } if (j.error) return toast("Couldn't save: " + j.error, false); sessions.push(j.session); day = j.session.date; draw(); }
});
$("sDelete").addEventListener("click", async () => {
  if (!confirm(`Delete "${editing.title}"?`)) return; $("dlg").close();
  let j; try { j = await LTCAuth.api("deleteSession", { id: editing.id, expectedUpdatedAt: editing.updatedAt }); } catch (er) { return toast(er.message, false); }
  if (j.error === "conflict") { toast("Someone else changed that session first. Refreshed.", false); return load(); }
  if (j.error) return toast("Couldn't delete: " + j.error, false);
  sessions = sessions.filter(x => x.id !== editing.id); draw();
});
$("add").addEventListener("click", () => openEdit(null));
$("dayTabs").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { day = b.dataset.d; draw(); } });
$("refresh").addEventListener("click", () => load());
async function setPub(value) { const j = await LTCAuth.api("setPublishedAll", { value, date: day }); if (j.error) return toast(j.error, false); toast(value === "yes" ? "Published this day." : "Unpublished this day.", true); load(); }
$("pubAll").addEventListener("click", () => confirm("Publish every session on this day to the public schedule?") && setPub("yes"));
$("unpubAll").addEventListener("click", () => confirm("Hide every session on this day from the public schedule?") && setPub("no"));
$("import").addEventListener("click", async () => {
  const draft = await (await fetch("data/schedule.json")).json();
  const list = draft.days.flatMap(d => d.items.map(it => ({ date: d.date, start: it.start, end: it.end, title: it.title, type: it.type, room: it.type === "session" || it.type === "plenary" ? (rooms[0] || {}).name || "" : "", speakers: "", description: it.notes || "", expected: "" })));
  if (!confirm(`Import ${list.length} draft sessions into the Sessions tab (unpublished)?`)) return;
  const j = await LTCAuth.api("importSessions", { sessions: list }); if (j.error) return toast(j.error, false); toast(`Imported ${j.count} sessions.`, true); load();
});
$("signOut").addEventListener("click", e => { e.preventDefault(); LTCAuth.signOut(); });

async function load() {
  $("who").textContent = LTCAuth.email();
  let j; try { j = await LTCAuth.api("adminSchedule"); } catch (e) { $("err").textContent = e.message; $("err").classList.remove("hidden"); return; }
  $("denied").classList.toggle("hidden", j.error !== "not admin");
  if (j.error) return;
  ({ rooms, sessions, speakers, types } = j); undo = []; $("tool").classList.remove("hidden"); draw();
}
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
