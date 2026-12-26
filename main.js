build();
async function load() {
  try {
    const r = await fetch("/api/status", { cache: "no-store" });
    if (!r.ok) throw new Error();
    data = await r.json();
    $("app").hidden = false;
    paint();
    $("time").textContent = "Checked at " + new Date().toLocaleTimeString();
  } catch {
    $("msg").textContent = "Statuses could not load. Check your internet connection.";
  }
}
load();
setInterval(() => { if (!document.hidden) load(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
