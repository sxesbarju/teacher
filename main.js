build();
const TITLES = /^(?:(?:mr|mrs|ms|miss|dr|sir|madam|smt|shri|sri|er|prof)(?:\.\s*|\s+)|(?:श्रीमती|श्री|सुश्री|डा\.|डॉ\.)\s*)+/i;
const initial = name => Array.from(name.replace(TITLES, "") || name)[0].toUpperCase();
const remember = name => { try { name ? localStorage.setItem("me", name) : localStorage.removeItem("me"); } catch {} };
const remembered = () => { try { return localStorage.getItem("me"); } catch { return null; } };
const ROLES = ["Principal", "Vice Principal", "Coordinator", "Teacher"];
let chosen = null, person = null, people = [], loaded = false, popTimer; // chosen: null = still picking
const leads = () => person.role !== "Teacher"; // these roles see the whole school
function showScope(name) {
  myName = name;
  view.cls = ""; view.status = ""; $("q").value = "";
  $("hello").textContent = `Welcome, ${chosen}`;
  $("scope").textContent = name ? "View all subjects" : "View my subjects";
  $("scope").hidden = leads();
  $("report").hidden = !leads();
  paint();
  tiles.forEach(t => t.tile.hidden = !!name && !papers.some(p => p.cls === t.cls && data[p.id]?.teacher === name));
}
function openApp() {
  $("picker").hidden = true;
  $("app").hidden = false;
  showScope(leads() ? "" : chosen);
}
function closePop() {
  clearTimeout(popTimer);
  if ($("pop").hidden) return;
  $("pop").hidden = true;
  (leads() ? $("report") : $("stats")).scrollIntoView({ block: "start" });
}
function welcome(who) {
  person = who;
  chosen = who.name;
  remember(chosen);
  openApp();
  const count = papers.filter(p => data[p.id]?.teacher === chosen).length;
  $("popName").textContent = chosen;
  $("popInfo").textContent = leads() ? `${who.role}: status of all subjects` : `You have ${count} subject paper${count === 1 ? "" : "s"}.`;
  $("pop").hidden = false;
  $("go").focus();
  popTimer = setTimeout(closePop, 3000);
}
function showPicker() {
  chosen = null;
  $("app").hidden = true;
  $("picker").hidden = false;
  $("pickHint").textContent = people.length ? "Tap your name to continue." : "The admin has not added any names yet.";
  $("names").replaceChildren(...people.map(who => {
    const b = el("button", "name");
    b.append(el("b", "", initial(who.name)), el("span", "", who.name), el("small", "", who.role));
    b.onclick = () => welcome(who);
    return b;
  }));
  $("msg").textContent = "";
}
$("go").onclick = closePop;
$("change").onclick = () => { remember(""); showPicker(); };
$("scope").onclick = () => showScope(myName ? "" : chosen);
async function load() {
  try {
    const r = await fetch("/api/status", { cache: "no-store" });
    if (!r.ok) throw new Error();
    const result = await r.json();
    data = result.papers;
    applyExam(result.exam);
    people = result.people.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.name.localeCompare(b.name));
    $("time").textContent = "Checked at " + new Date().toLocaleTimeString();
    const me = chosen && people.find(p => p.name === chosen);
    const saved = !loaded && people.find(p => p.name === remembered());
    if (saved) { person = saved; chosen = saved.name; openApp(); $("msg").textContent = ""; }
    else if (!loaded || !me) showPicker();
    else {
      const changed = person.role !== me.role;
      person = me;
      if (changed) openApp(); else paint();
    }
    loaded = true;
  } catch {
    $("msg").textContent = "Statuses could not load. Check your internet connection.";
  }
}
load();
setInterval(() => { if (!document.hidden) load(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
