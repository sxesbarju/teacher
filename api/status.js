// Teachers can read statuses. With their PIN they can review their own paper or send photos of it.
// They cannot change a status or see any photo.
const crypto = require("crypto");
const FIRST = "3rd Terminal Examination 2083";
const CALENDAR = [{"date": "2027-01-10", "name": "School holiday"}, {"date": "2027-01-11", "name": "Prithvi Jayanti"}, {"date": "2027-01-15", "name": "Maghe Sankranti"}, {"date": "2027-01-18", "name": "Classes resume"}, {"date": "2027-01-29", "name": "Result day"}]; // until the admin edits it
const hash = s => crypto.createHash("sha256").update(String(s)).digest();
async function redis(token, ...cmd) {
  const r = await fetch(process.env.KV_REST_API_URL, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error("Database error");
  return (await r.json()).result;
}
const paperKey = exam => exam === FIRST ? "sxes:2083:term3" : "sxes:exam:" + exam;
// Checks a PIN; ten wrong tries lock that name for 15 minutes.
async function checkPin(name, pin) {
  const run = (...cmd) => redis(process.env.KV_REST_API_TOKEN, ...cmd);
  const fails = "sxes:pinfail:" + name;
  if (Number(await run("GET", fails)) >= 10) return [429, "Too many wrong PINs. Try after 15 minutes."];
  const saved = await run("HGET", "sxes:pins", name);
  if (!saved) return null; // no PIN set: the name alone signs in
  if (crypto.timingSafeEqual(hash(pin), hash(saved))) return null;
  await run("INCR", fails);
  await run("EXPIRE", fails, 900);
  return [401, "Wrong PIN"];
}
async function read(req, res) {
  const token = process.env.KV_REST_API_READ_ONLY_TOKEN;
  const pairs = async key => {
    const list = (await redis(token, "HGETALL", key)) || [], out = {};
    for (let i = 0; i < list.length; i += 2) out[list[i]] = list[i + 1];
    return out;
  };
  const parsed = async key => Object.fromEntries(Object.entries(await pairs(key)).map(([k, v]) => [k, JSON.parse(v)]));
  const exam = (await redis(token, "GET", "sxes:exam")) || FIRST;
  const roles = await pairs("sxes:people");
  const pins = await pairs("sxes:pins");
  const base = { exam, people: Object.entries(roles).map(([name, role]) => ({ name, role, hasPin: !!pins[name] })) };
  let name = "";
  try { name = decodeURIComponent(req.headers["x-name"] || ""); } catch {}
  // Without a correct PIN only the list of names is sent.
  if (!name) return res.status(200).json({ ...base, signedIn: false });
  const problem = roles[name] ? await checkPin(name, req.headers["x-pin"] || "") : [403, "This name is no longer in the list."];
  if (problem) return res.status(200).json({ ...base, signedIn: false, error: problem[1] });
  const papers = await parsed(paperKey(exam));
  // Question papers are shown only to names protected by a PIN.
  const allowed = id => !!pins[name] && [3, 4].includes(papers[id]?.s) && (roles[name] !== "Teacher" || papers[id].teacher === name);
  const pdfs = Object.fromEntries(Object.entries(await parsed("sxes:pdfs:" + exam)).filter(([id]) => allowed(id)));
  if (req.query?.photo) {
    const id = String(req.query.photo), page = Number(req.query.part);
    const meta = JSON.parse((await redis(token, "HGET", "sxes:photos:" + exam, id)) || "{}");
    if (!pins[name] || papers[id]?.teacher !== name || !Number.isInteger(page) || page < 0 || page >= (meta.pages || 0)) return res.status(403).json({ error: "You cannot view this photo." });
    return res.status(200).json({ data: await redis(token, "GET", `sxes:photo:${exam}:${id}:${page}`) });
  }
  const wanted = req.query?.pdf;
  if (wanted) {
    const part = Number(req.query.part);
    if (!Object.hasOwn(pdfs, wanted) || !Number.isInteger(part) || part < 0 || part >= pdfs[wanted].parts) return res.status(403).json({ error: "You cannot view this paper." });
    return res.status(200).json({ data: await redis(token, "GET", `sxes:pdf:${exam}:${wanted}:${part}`) });
  }
  res.status(200).json({
    ...base, signedIn: true, papers, pdfs,
    subjects: JSON.parse((await redis(token, "GET", "sxes:subjects:" + exam)) || "{}"),
    deadline: (await redis(token, "GET", "sxes:deadline:" + exam)) || "",
    marks: (await redis(token, "GET", "sxes:marks:" + exam)) || "",
    result: (await redis(token, "GET", "sxes:result:" + exam)) || (exam === FIRST ? "2027-01-29" : ""),
    calendar: JSON.parse((await redis(token, "GET", "sxes:calendar")) || "null") || CALENDAR,
    reviews: await parsed("sxes:review:" + exam),
    photos: await parsed("sxes:photos:" + exam),
    log: await parsed("sxes:log:" + exam)
  });
}
async function write(req, res) {
  const run = (...cmd) => redis(process.env.KV_REST_API_TOKEN, ...cmd);
  const { type, id, by, pin, exam, ok, note = "", page, image } = req.body || {};
  if (!/^c[0-8]-(d[0-6]|x\d{1,2})$/.test(id) || typeof by !== "string" || !by) return res.status(400).json({ error: "Invalid data" });
  const problem = await checkPin(by, pin);
  if (problem) return res.status(problem[0]).json({ error: problem[1] });
  const current = (await run("GET", "sxes:exam")) || FIRST;
  const row = JSON.parse((await run("HGET", paperKey(current), id)) || "{}");
  if (exam !== current || row.teacher !== by) return res.status(409).json({ error: "This paper changed. Refresh the page." });
  if (type === "review") {
    if (row.s !== 3 || typeof ok !== "boolean" || typeof note !== "string" || note.length > 200 || (!ok && !note.trim())) return res.status(400).json({ error: "Invalid data" });
    const review = { ok, note: ok ? "" : note.trim(), by };
    await run("HSET", "sxes:review:" + current, id, JSON.stringify(review));
    return res.status(200).json(review);
  }
  if (type === "removephoto") {
    if (!(await run("HGET", "sxes:pins", by))) return res.status(403).json({ error: "Ask the office for a PIN to remove photos." });
    if ((row.s || 0) > 1) return res.status(409).json({ error: "Typing has started, so photos cannot be removed." });
    const meta = JSON.parse((await run("HGET", "sxes:photos:" + current, id)) || "{}");
    if (!Number.isInteger(page) || page < 0 || page >= (meta.pages || 0)) return res.status(400).json({ error: "Photo not found." });
    const key = n => `sxes:photo:${current}:${id}:${n}`;
    for (let n = page; n < meta.pages - 1; n++) await run("SET", key(n), await run("GET", key(n + 1)), "EX", 7776000);
    await run("DEL", key(meta.pages - 1));
    meta.pages -= 1;
    if (meta.pages) await run("HSET", "sxes:photos:" + current, id, JSON.stringify(meta));
    else {
      await run("HDEL", "sxes:photos:" + current, id);
      // If only the photos had marked it received, it goes back to not received.
      if (row.s === 1 && row.fromPhoto) await run("HSET", paperKey(current), id, JSON.stringify({ ...row, s: 0, fromPhoto: false }));
    }
    return res.status(200).json({ pages: meta.pages });
  }
  if (type !== "photo" || ![0, 1, undefined].includes(row.s) || ![0, 1, 2, 3, 4].includes(page) ||
      typeof image !== "string" || image.length > 600000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image))
    return res.status(400).json({ error: "This photo cannot be sent." });
  // Photos are deleted automatically after 90 days.
  await run("SET", `sxes:photo:${current}:${id}:${page}`, image, "EX", 7776000);
  const meta = { by, pages: page + 1, at: new Date().toISOString() };
  await run("HSET", "sxes:photos:" + current, id, JSON.stringify(meta));
  if (page === 0) {
    const events = JSON.parse((await run("HGET", "sxes:log:" + current, id)) || "[]");
    await run("HSET", "sxes:log:" + current, id, JSON.stringify([...events, { s: "photo", at: meta.at }].slice(-20)));
  }
  // The first photo of a paper marks it as received.
  if (!row.s) {
    const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Kathmandu" });
    await run("HSET", paperKey(current), id, JSON.stringify({ ...row, s: 1, date, fromPhoto: true }));
    const events = JSON.parse((await run("HGET", "sxes:log:" + current, id)) || "[]");
    await run("HSET", "sxes:log:" + current, id, JSON.stringify([...events, { s: 1, at: meta.at }].slice(-20)));
  }
  res.status(200).json(meta);
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const { KV_REST_API_URL, KV_REST_API_TOKEN, KV_REST_API_READ_ONLY_TOKEN } = process.env;
  if (!KV_REST_API_URL || !KV_REST_API_TOKEN || !KV_REST_API_READ_ONLY_TOKEN) return res.status(500).json({ error: "Database not connected" });
  try {
    if (req.method === "GET") return await read(req, res);
    if (req.method === "POST") return await write(req, res);
    res.status(405).json({ error: "Not allowed" });
  } catch { res.status(502).json({ error: "Database error. Try again." }); }
};
