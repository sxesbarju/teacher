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
async function read(req, res) {
  const token = process.env.KV_REST_API_READ_ONLY_TOKEN;
  const pairs = async key => {
    const list = (await redis(token, "HGETALL", key)) || [], out = {};
    for (let i = 0; i < list.length; i += 2) out[list[i]] = list[i + 1];
    return out;
  };
  const parsed = async key => Object.fromEntries(Object.entries(await pairs(key)).map(([k, v]) => [k, JSON.parse(v)]));
  const exam = (await redis(token, "GET", "sxes:exam")) || FIRST;
  res.status(200).json({
    exam,
    papers: await parsed(paperKey(exam)),
    people: Object.entries(await pairs("sxes:people")).map(([name, role]) => ({ name, role })),
    deadline: (await redis(token, "GET", "sxes:deadline:" + exam)) || "",
    marks: (await redis(token, "GET", "sxes:marks:" + exam)) || "",
    // 29 January 2027 is 15 Magh 2083, the result date printed in the 3rd terminal routine.
    result: (await redis(token, "GET", "sxes:result:" + exam)) || (exam === FIRST ? "2027-01-29" : ""),
    reviews: await parsed("sxes:review:" + exam),
    subjects: JSON.parse((await redis(token, "GET", "sxes:subjects:" + exam)) || "{}"),
    calendar: JSON.parse((await redis(token, "GET", "sxes:calendar")) || "null") || CALENDAR,
    photos: await parsed("sxes:photos:" + exam),
    log: await parsed("sxes:log:" + exam)
  });
}
async function write(req, res) {
  const run = (...cmd) => redis(process.env.KV_REST_API_TOKEN, ...cmd);
  const { type, id, by, pin, exam, ok, note = "", page, image } = req.body || {};
  if (!/^c[0-8]-(d[0-6]|x\d{1,2})$/.test(id) || typeof by !== "string" || !by) return res.status(400).json({ error: "Invalid data" });
  // Ten wrong PINs lock that name for 15 minutes.
  const fails = "sxes:pinfail:" + by;
  if (Number(await run("GET", fails)) >= 10) return res.status(429).json({ error: "Too many wrong PINs. Try after 15 minutes." });
  const saved = await run("HGET", "sxes:pins", by);
  if (!saved) return res.status(403).json({ error: "Ask the office to set your PIN." });
  if (!crypto.timingSafeEqual(hash(pin), hash(saved))) {
    await run("INCR", fails);
    await run("EXPIRE", fails, 900);
    return res.status(401).json({ error: "Wrong PIN" });
  }
  const current = (await run("GET", "sxes:exam")) || FIRST;
  const row = JSON.parse((await run("HGET", paperKey(current), id)) || "{}");
  if (exam !== current || row.teacher !== by) return res.status(409).json({ error: "This paper changed. Refresh the page." });
  if (type === "review") {
    if (row.s !== 3 || typeof ok !== "boolean" || typeof note !== "string" || note.length > 200 || (!ok && !note.trim())) return res.status(400).json({ error: "Invalid data" });
    const review = { ok, note: ok ? "" : note.trim(), by };
    await run("HSET", "sxes:review:" + current, id, JSON.stringify(review));
    return res.status(200).json(review);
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
