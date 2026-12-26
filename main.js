build();
const TITLES = /^(?:(?:mr|mrs|ms|miss|md|mohd|dr|sir|madam|smt|shri|sri|er|prof)(?:\.\s*|\s+)|(?:श्रीमती|श्री|सुश्री|डा\.|डॉ\.)\s*)+/i;
const initial = name => Array.from(name.replace(TITLES, "") || name)[0].toUpperCase();
let auth = null; // name and PIN, kept on this device until Change teacher
try { auth = JSON.parse(localStorage.getItem("auth")); } catch {}
const keep = () => { try { auth ? localStorage.setItem("auth", JSON.stringify(auth)) : localStorage.removeItem("auth"); } catch {} };
const authHeaders = () => auth ? { "x-name": encodeURIComponent(auth.name), "x-pin": auth.pin } : {};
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
    b.onclick = () => who.hasPin ? askPin(who) : signInOpen(who);
    return b;
  }));
  $("msg").textContent = "";
}
$("go").onclick = closePop;
$("change").onclick = () => { auth = null; keep(); data = {}; pdfs = {}; showPicker(); };
let asked = null;
async function signInOpen(who) {
  auth = { name: who.name, pin: "" };
  const problem = await load();
  if (problem === "") { keep(); welcome(people.find(p => p.name === who.name)); }
  else { auth = null; $("msg").textContent = problem || "Could not connect. Try again."; }
}
function askPin(who) {
  asked = who;
  $("pinName").textContent = who.name;
  $("pinError").textContent = "";
  $("pinInput").value = "";
  $("pinBox").hidden = false;
  $("pinInput").focus();
}
$("pinCancel").onclick = () => { $("pinBox").hidden = true; };
$("pinForm").onsubmit = async e => {
  e.preventDefault();
  auth = { name: asked.name, pin: $("pinInput").value };
  const problem = await load();
  if (problem !== "") { auth = null; $("pinError").textContent = problem || "Could not connect. Try again."; return; }
  keep();
  $("pinBox").hidden = true;
  welcome(people.find(p => p.name === auth.name));
};
$("scope").onclick = () => showScope(myName ? "" : chosen);
// Returns "" when signed in, otherwise the reason.
async function load() {
  try {
    const r = await fetch("/api/status", { cache: "no-store", headers: authHeaders() });
    if (!r.ok) throw new Error();
    const result = await r.json();
    applyExam(result.exam);
    exam = result.exam;
    people = result.people.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role) || a.name.replace(TITLES, "").localeCompare(b.name.replace(TITLES, "")));
    if (!result.signedIn) {
      // A changed or removed PIN signs the device out.
      if (result.error && loaded && chosen) { auth = null; keep(); }
      if (!loaded || chosen || !auth) showPicker();
      if (result.error) $("msg").textContent = result.error;
      loaded = true;
      return result.error || "Sign in";
    }
    const me = people.find(p => p.name === auth.name);
    const changed = !chosen || person.role !== me.role;
    person = me;
    chosen = me.name;
    data = result.papers;
    ({ reviews, deadline, photos, log, pdfs } = result);
    dates = { marks: result.marks, result: result.result };
    showCalendar(result.calendar);
    applySubjects(result.subjects);
    $("time").textContent = "Checked at " + new Date().toLocaleTimeString();
    $("msg").textContent = "";
    if (changed) openApp(); else paint();
    loaded = true;
    return "";
  } catch (error) {
    console.error(error);
    $("msg").textContent = "Statuses could not load. Check your internet connection.";
  }
}
load();
setInterval(() => { if (!document.hidden) load(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });

let reviews = {}, deadline = "", exam = EXAM;
const DATES = ["2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-12", "2027-01-13", "2027-01-14"]; // AD dates of DAYS
const nepalToday = () => new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kathmandu" }));
const daysTo = date => Math.round((new Date(date) - nepalToday()) / 864e5);
async function send(p, ok) {
  const note = p.note.value.trim();
  if (!ok && !note) { p.note.hidden = false; p.note.focus(); p.said.textContent = "Write what is wrong, then tap Needs correction again."; return; }
  try {
    const r = await fetch("/api/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "review", id: p.id, by: chosen, pin: auth.pin, ok, note, exam }) });
    const json = await r.json();
    if (!r.ok) { p.said.textContent = json.error; return; }
    reviews[p.id] = json;
    p.note.value = "";
    p.note.hidden = true;
    paint();
  } catch { p.said.textContent = "Not sent. Refresh and try again."; }
}
function extras(p) {
  if (!p.due) {
    p.due = el("small", "due");
    p.said = el("small");
    p.box = el("div", "check");
    const yes = el("button", "", "Approve"), no = el("button", "", "Needs correction");
    p.note = el("input");
    p.note.placeholder = "What needs to change?";
    p.note.maxLength = 200;
    p.note.hidden = true;
    yes.onclick = () => send(p, true);
    no.onclick = () => send(p, false);
    p.box.append(yes, no, p.note);
    p.file = el("input");
    p.file.type = "file";
    p.file.accept = "image/*";
    p.file.multiple = true;
    p.file.setAttribute("aria-label", "Photos of your question paper");
    const sendPhoto = el("button", "", "Send photos");
    sendPhoto.onclick = () => upload(p, sendPhoto);
    p.upload = el("div", "check");
    p.upload.append(el("small", "", "Send photos of your paper (up to 5 pages)"), p.file, sendPhoto);
    p.view = el("button", "viewpdf", "View question paper");
    p.view.onclick = () => viewPaper(p);
    p.photos = el("button", "viewpdf");
    p.photos.onclick = () => viewPhotos(p);
    p.node.append(p.due, p.view, p.photos, p.box, p.upload, p.said);
  }
  const n = statusOf(p), left = deadline ? daysTo(deadline) : null, r = reviews[p.id];
  p.due.hidden = n !== 0 || left === null;
  p.due.textContent = left < 0 ? "Overdue" : left === 0 ? "Due today" : `${left} days left to submit`;
  p.due.classList.toggle("late", left <= 0);
  p.box.hidden = n !== 3 || !chosen || data[p.id]?.teacher !== chosen;
  const own = !!chosen && data[p.id]?.teacher === chosen;
  p.upload.hidden = !own || n > 1;
  p.view.hidden = !pdfs[p.id] || (n !== 3 && n !== 4);
  const sent = photos[p.id];
  p.said.textContent = n === 3 && r ? (r.ok ? "Approved" : "Correction requested: " + r.note) : n <= 1 && sent ? `Photos sent: ${sent.pages}` : "";
  if ((n === 3 || n === 4) && !person.hasPin && (own || leads())) p.said.textContent = p.said.textContent || "Ask the office for a PIN to view this paper.";
  p.photos.hidden = !own || !person.hasPin || !sent;
  p.photos.textContent = `View photos (${sent?.pages || 0})`;
  showHistory(p, log[p.id]);
}
function soon() {
  const box = $("soon");
  box.hidden = exam !== EXAM;
  const mine = papers.filter(p => (!myName || data[p.id]?.teacher === myName) && statusOf(p) !== 5);
  const coming = [...new Set(mine.map(p => p.day))].map(day => ({ day, left: daysTo(DATES[day]) })).filter(x => x.left >= 0).sort((a, b) => a.left - b.left);
  let show = coming.filter(x => x.left <= 1);
  if (!show.length) show = coming.slice(0, 1);
  if (!show.length) box.hidden = true;
  box.replaceChildren(...show.map(({ day, left }) => {
    const part = el("div"), tags = el("div", "tags");
    const list = mine.filter(p => p.day === day), waiting = list.filter(p => statusOf(p) !== 4).length;
    part.append(el("strong", "", left === 0 ? "Today’s papers" : left === 1 ? "Tomorrow’s papers" : "Next exam day"), el("small", "", DAYS[day]));
    if (waiting) part.append(el("small", "due late", `${waiting} not ready`));
    tags.append(...list.map(p => el("span", "s" + statusOf(p), `${statusOf(p) === 4 ? "✓" : "!"} ${p.cls}: ${p.subject}`)));
    part.append(tags);
    return part;
  }));
}
const paintBase = paint;
paint = () => { paintBase(); papers.forEach(extras); soon(); };

let photos = {}, log = {};
// Makes each photo small enough to send, while keeping the writing readable.
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  for (let side = 1600; side >= 700; side -= 300) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height)), canvas = el("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const image = canvas.toDataURL("image/jpeg", 0.7);
    if (image.length <= 600000) return image;
  }
  throw new Error("This photo is too large.");
}
async function upload(p, button) {
  const files = [...p.file.files];
  if (!files.length || files.length > 5) { p.said.textContent = "Choose 1 to 5 photos."; return; }
  button.disabled = true;
  try {
    for (let page = 0; page < files.length; page++) {
      p.said.textContent = `Sending page ${page + 1} of ${files.length}`;
      const image = await shrink(files[page]);
      const r = await fetch("/api/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "photo", id: p.id, by: chosen, pin: auth.pin, exam, page, image }) });
      const json = await r.json();
      if (!r.ok) throw new Error(json.error);
      photos[p.id] = json;
      if (!statusOf(p)) data[p.id] = { ...data[p.id], s: 1 };
    }
    p.file.value = "";
    paint();
  } catch (e) { p.said.textContent = e.message || "Not sent. Try again."; }
  button.disabled = false;
}

let dates = {};
function countdown() {
  const rows = [["marks", "to submit marks"], ["result", "to result day"]].filter(([key]) => dates[key]).map(([key, label]) => {
    const left = daysTo(dates[key]), part = el("div", left >= 0 && left <= 3 ? "urgent" : "");
    const day = new Date(dates[key]).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    const past = key === "marks" ? "Marks date has passed" : "Results are published";
    part.append(el("b", "", left > 0 ? left : left === 0 ? "!" : "✓"), el("span", "", left > 0 ? `days ${label}` : left === 0 ? (key === "marks" ? "Submit marks today" : "Result day is today") : past), el("small", "", day));
    return part;
  });
  $("results").hidden = !rows.length;
  $("results").replaceChildren(...rows);
}
const paintDates = paint;
paint = () => { paintDates(); countdown(); };
function showCalendar(list = []) {
  const coming = list.filter(d => daysTo(d.date) >= 0 && (exam !== EXAM || d.date >= FIRST) && (!dates.result || d.date <= dates.result));
  $("calendar").hidden = !coming.length;
  $("calendarList").replaceChildren(...coming.map(d => {
    const left = daysTo(d.date), row = el("li");
    row.append(el("strong", "", d.name), el("small", "", dayName(d.date)), el("span", "", left === 0 ? "Today" : left === 1 ? "Tomorrow" : `in ${left} days`));
    return row;
  }));
  $("nextEvent").textContent = coming.length ? coming[0].name : "";
}

// The paper is drawn as pictures, with the viewer's name across it. There is no file link to download.
let pdfs = {}, viewing = 0;
const CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
const loadPdfJs = () => window.pdfjsLib ? Promise.resolve() : new Promise((done, fail) => {
  const script = el("script");
  script.src = CDN + "pdf.min.js";
  script.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + "pdf.worker.min.js"; done(); };
  script.onerror = () => { script.remove(); fail(new Error()); };
  document.head.append(script);
});
async function viewPaper(p) {
  const turn = ++viewing, pages = $("pdfPages");
  $("pdfTitle").textContent = `${p.cls}: ${p.subject}`;
  pages.replaceChildren(el("p", "", "Opening…"));
  $("pdfView").hidden = false;
  try {
    let text = "";
    for (let part = 0; part < pdfs[p.id].parts; part++) {
      const r = await fetch(`/api/status?pdf=${p.id}&part=${part}`, { cache: "no-store", headers: authHeaders() });
      if (!r.ok) throw new Error();
      text += (await r.json()).data;
    }
    await loadPdfJs();
    const doc = await pdfjsLib.getDocument({ data: Uint8Array.from(atob(text), c => c.charCodeAt(0)), isEvalSupported: false }).promise;
    if (turn !== viewing) return;
    pages.replaceChildren();
    for (let n = 1; n <= doc.numPages && turn === viewing; n++) {
      const page = await doc.getPage(n), view = page.getViewport({ scale: 1400 / page.getViewport({ scale: 1 }).width });
      const canvas = el("canvas"), ctx = canvas.getContext("2d");
      canvas.width = view.width;
      canvas.height = view.height;
      pages.append(canvas);
      await page.render({ canvasContext: ctx, viewport: view }).promise;
      ctx.font = "bold 56px sans-serif";
      ctx.fillStyle = "rgba(20,39,78,.14)";
      ctx.textAlign = "center";
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(-Math.PI / 5);
      for (let y = -600; y <= 600; y += 400) ctx.fillText(chosen, 0, y);
    }
  } catch {
    if (turn === viewing) pages.replaceChildren(el("p", "", "The paper could not be opened. Try again."));
  }
}
function closePaper() { viewing++; $("pdfView").hidden = true; $("pdfPages").replaceChildren(); }
$("pdfClose").onclick = closePaper;
$("change").addEventListener("click", closePaper);
$("pdfView").oncontextmenu = e => e.preventDefault();
async function viewPhotos(p) {
  const turn = ++viewing, pages = $("pdfPages"), count = photos[p.id]?.pages || 0;
  $("pdfTitle").textContent = `${p.cls}: ${p.subject}`;
  pages.replaceChildren(el("p", "", "Opening…"));
  $("pdfView").hidden = false;
  try {
    const items = [];
    for (let n = 0; n < count; n++) {
      const r = await fetch(`/api/status?photo=${p.id}&part=${n}`, { cache: "no-store", headers: authHeaders() });
      if (!r.ok) throw new Error();
      const item = el("figure"), img = el("img"), remove = el("button", "", "Remove this photo");
      img.src = (await r.json()).data;
      img.alt = "Page " + (n + 1);
      remove.hidden = statusOf(p) > 1;
      remove.onclick = () => {
        if (!remove.dataset.sure) { remove.dataset.sure = "1"; remove.textContent = "Tap again to remove"; return; }
        removePhoto(p, n);
      };
      item.append(img, remove);
      items.push(item);
    }
    if (turn === viewing) pages.replaceChildren(...items);
  } catch {
    if (turn === viewing) pages.replaceChildren(el("p", "", "The photos could not be opened. Try again."));
  }
}
async function removePhoto(p, page) {
  $("pdfPages").querySelectorAll("button").forEach(b => b.disabled = true);
  try {
    const r = await fetch("/api/status", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "removephoto", id: p.id, by: chosen, pin: auth.pin, exam, page }) });
    const json = await r.json();
    if (!r.ok) throw new Error(json.error);
    if (json.pages) { photos[p.id].pages = json.pages; viewPhotos(p); } else closePaper();
    await load();
  } catch (e) { $("pdfPages").prepend(el("p", "", e.message || "Not removed. Try again.")); }
}
