// Read only: this project has no way to change a status.
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Read only" });
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_READ_ONLY_TOKEN;
  if (!url || !token) return res.status(500).json({ error: "Database not connected" });
  const run = async cmd => {
    const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) });
    if (!r.ok) throw new Error();
    return (await r.json()).result;
  };
  const read = async key => {
    const list = (await run(["HGETALL", key])) || [], out = [];
    for (let i = 0; i < list.length; i += 2) out.push([list[i], list[i + 1]]);
    return out;
  };
  const first = "3rd Terminal Examination 2083";
  let rows, staff, exam;
  try {
    exam = (await run(["GET", "sxes:exam"])) || first;
    [rows, staff] = await Promise.all([read(exam === first ? "sxes:2083:term3" : "sxes:exam:" + exam), read("sxes:people")]);
  }
  catch { return res.status(502).json({ error: "Database error" }); }
  const papers = Object.fromEntries(rows.map(([id, v]) => [id, JSON.parse(v)]));
  res.status(200).json({ exam, papers, people: staff.map(([name, role]) => ({ name, role })) });
};
