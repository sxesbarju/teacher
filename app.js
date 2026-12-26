const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const papers = [], chips = [], tiles = [];
let data = {};
const view = { cls: "", status: "", byDate: false };
let myName = "";
try { myName = localStorage.getItem("teacher") || ""; } catch {}
const statusOf = p => ST[data[p.id]?.s] ? data[p.id].s : 0;
const shown = () => papers.filter(p => !p.node.hidden);
function toggle(key, value) { view[key] = view[key] === value ? "" : value; paint(); }
// The routine in data.js, with the admin's changes on top. Ids never move, so statuses stay attached.
let subjects = {}, extendPaper;
function subjectList() {
  const all = {};
  ROUTINE.forEach((row, c) => row.forEach((name, day) => { if (name) all[`c${c}-d${day}`] = { name, day }; }));
  return Object.entries({ ...all, ...subjects }).filter(([, s]) => s);
}
function makePapers() {
  papers.length = 0;
  const list = subjectList();
  CLASSES.forEach((cls, c) => {
    list.filter(([id]) => id.startsWith(`c${c}-`)).sort((a, b) => a[1].day - b[1].day).forEach(([id, { name: subject, day: i }]) => {
      const p = { id, cls, subject, day: i, node: el("article", "card paper"), info: el("small"), badge: el("span", "badge"), steps: el("div", "steps") };
      for (let n = 0; n < 4; n++) p.steps.append(el("i"));
      p.node.append(el("strong", "", subject), el("small", "", cls), el("small", "when", `Exam on ${DAYS[i]}`), p.info, p.badge, p.steps);
      if (extendPaper) extendPaper(p);
      papers.push(p);
    });
  });
}
function applySubjects(next = {}) {
  if (JSON.stringify(next) === JSON.stringify(subjects)) return false;
  subjects = next;
  makePapers();
  arrange();
  return true;
}
function build(extend) {
  extendPaper = extend;
  makePapers();
  CLASSES.forEach((cls, c) => {
    const tile = el("button", "tile"), bar = el("progress"), count = el("small");
    tile.append(el("span", "", cls), bar, count);
    tile.onclick = () => toggle("cls", cls);
    $("classes").append(tile);
    tiles.push({ cls, tile, bar, count });
  });
  ST.forEach((label, n) => {
    const b = el("button", "chip s" + n), count = el("b");
    b.append(count, el("span", "", label));
    b.onclick = () => toggle("status", n);
    $("stats").append(b);
    chips.push({ n, b, count });
  });
  $("q").oninput = paint;
  $("fT").onchange = () => { myName = $("fT").value; try { localStorage.setItem("teacher", myName); } catch {} paint(); };
  $("gClass").onclick = () => { view.byDate = false; arrange(); };
  $("gDate").onclick = () => { view.byDate = true; arrange(); };
  $("exam").textContent = EXAM;
  const today = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kathmandu" }));
  const left = Math.round((new Date(FIRST) - today) / 864e5);
  $("days").textContent = Math.max(left, 0);
  $("daysText").textContent = left > 0 ? `day${left === 1 ? "" : "s"} to the first exam` : "Exams have started";
  arrange();
}
function arrange() {
  $("list").replaceChildren(...(view.byDate ? DAYS : CLASSES).map((title, i) => {
    const section = el("section"), grid = el("div", "grid");
    grid.append(...papers.filter(p => view.byDate ? p.day === i : p.cls === title).map(p => p.node));
    section.append(el("h2", "", title), grid);
    return section;
  }));
  $("gClass").setAttribute("aria-pressed", !view.byDate);
  $("gDate").setAttribute("aria-pressed", view.byDate);
  paint();
}
function paint() {
  const names = [...new Set(Object.values(data).map(d => d.teacher).filter(Boolean))].sort();
  if (myName && !names.includes(myName)) names.push(myName); // someone with no papers yet
  $("fT").replaceChildren(new Option("All teachers", ""), ...names.map(n => new Option(n, n)));
  const teacher = myName;
  $("fT").value = teacher;
  const words = $("q").value.trim().toLowerCase();
  const mine = papers.filter(p => !teacher || data[p.id]?.teacher === teacher);
  papers.forEach(p => {
    const d = data[p.id] || {}, n = statusOf(p);
    p.node.className = "card paper s" + n + (p.node.classList.contains("saved") ? " saved" : "");
    p.badge.textContent = ST[n];
    p.info.textContent = [d.teacher, d.date && "Updated " + d.date].filter(Boolean).join(", ");
    p.steps.hidden = n === 5;
    [...p.steps.children].forEach((s, i) => s.className = i < n ? "on" : "");
    p.node.hidden = !mine.includes(p) || (view.cls && p.cls !== view.cls) || (view.status !== "" && n !== view.status) ||
      !`${p.cls} ${p.subject} ${d.teacher || ""}`.toLowerCase().includes(words);
    if (p.sync) p.sync(d, n);
  });
  [...$("list").children].forEach(s => s.hidden = ![...s.lastChild.children].some(node => !node.hidden));
  const tally = list => {
    const need = list.filter(p => statusOf(p) !== 5);
    return [need.filter(p => statusOf(p) === 4).length, need.length];
  };
  const [ready, need] = tally(mine), pct = need ? Math.round(ready * 100 / need) : 0;
  $("ring").style.setProperty("--p", pct);
  $("pct").textContent = pct + "%";
  $("sum").textContent = `${ready} of ${need} papers ready`;
  $("who").textContent = teacher ? `Papers for ${teacher}` : "Whole school";
  chips.forEach(c => { c.count.textContent = mine.filter(p => statusOf(p) === c.n).length; c.b.setAttribute("aria-pressed", view.status === c.n); });
  tiles.forEach(t => {
    const [r, total] = tally(mine.filter(p => p.cls === t.cls));
    t.bar.max = total || 1; t.bar.value = r;
    t.count.textContent = `${r}/${total} ready`;
    t.tile.setAttribute("aria-pressed", view.cls === t.cls);
  });
  if ($("people")) report();
  $("msg").textContent = shown().length ? "" : "No papers match. Tap a selected card again or clear the search.";
}
// Report: who has given their papers and who has not.
function report() {
  const names = [...new Set(papers.map(p => data[p.id]?.teacher).filter(Boolean))];
  const rows = names.map(name => {
    const list = papers.filter(p => (data[p.id]?.teacher || "") === name && statusOf(p) !== 5);
    return { name, list, pending: list.filter(p => statusOf(p) === 0) };
  }).filter(r => r.list.length).sort((a, b) => b.pending.length - a.pending.length);
  const all = rows.flatMap(r => r.list), waiting = rows.flatMap(r => r.pending).length;
  $("given").textContent = all.length - waiting;
  $("notGiven").textContent = waiting;
  $("people").replaceChildren(...rows.map((r, i) => {
    const card = el("article", "card person " + (r.pending.length ? "late" : "done")), bar = el("div", "bar"), fill = el("i");
    card.style.setProperty("--i", i);
    fill.style.width = (r.list.length - r.pending.length) * 100 / r.list.length + "%";
    bar.append(fill);
    card.append(el("strong", "", r.name), el("small", "", `Given ${r.list.length - r.pending.length} of ${r.list.length}`), bar);
    const tags = el("div", "tags");
    r.list.forEach(p => tags.append(el("span", statusOf(p) === 0 ? "no" : "yes", `${statusOf(p) === 0 ? "✗" : "✓"} ${p.cls}: ${p.subject}`)));
    card.append(tags);
    return card;
  }));
}
// The dates in data.js belong to one exam only, so hide them for any other.
function applyExam(name) {
  $("exam").textContent = name;
  const other = name !== EXAM;
  document.body.classList.toggle("noroutine", other);
  if (other && view.byDate) { view.byDate = false; arrange(); }
}
// Dated history of one paper, in Nepal time.
function showHistory(p, events) {
  if (!p.history) {
    p.history = el("details", "history");
    p.list = el("ul");
    p.history.append(el("summary", "", "History"), p.list);
    p.node.append(p.history);
  }
  p.history.hidden = !events?.length;
  const when = at => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kathmandu" });
  p.list.replaceChildren(...(events || []).map(e => el("li", "", `${e.s === "photo" ? "Photo sent" : ST[e.s]}: ${when(e.at)}`)));
}
const dayName = date => new Date(date).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
(() => {
  const header = document.querySelector("header");
  // Two different limits stop the header from flickering between sizes.
  addEventListener("scroll", () => {
    if (scrollY > 80) header.classList.add("small");
    else if (scrollY < 10) header.classList.remove("small");
  }, { passive: true });
  // A website may hide the browser's tabs only after a tap, using full screen.
  if (!document.documentElement.requestFullscreen || matchMedia("(display-mode: standalone)").matches) return;
  const button = el("button", "full", "⛶");
  button.setAttribute("aria-label", "Full screen");
  button.title = "Full screen";
  button.onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
  header.querySelector(".wrap").append(button);
})();
