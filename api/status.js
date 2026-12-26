// Read only: this project has no way to change a status.
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Read only" });
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_READ_ONLY_TOKEN;
  if (!url || !token) return res.status(500).json({ error: "Database not connected" });
  const read = async key => {
    const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(["HGETALL", key]) });
    if (!r.ok) throw new Error();
    const list = (await r.json()).result || [], out = [];
    for (let i = 0; i < list.length; i += 2) out.push([list[i], list[i + 1]]);
    return out;
  };
  let rows, staff;
  try { [rows, staff] = await Promise.all([read("sxes:2083:term3"), read("sxes:people")]); }
  catch { return res.status(502).json({ error: "Database error" }); }
  const papers = Object.fromEntries(rows.map(([id, v]) => [id, JSON.parse(v)]));
  res.status(200).json({ papers, people: staff.map(([name, role]) => ({ name, role })) });
};
