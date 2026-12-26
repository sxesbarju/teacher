// Read only: this project has no way to change a status.
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Read only" });
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_READ_ONLY_TOKEN;
  if (!url || !token) return res.status(500).json({ error: "Database not connected" });
  const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(["HGETALL", "sxes:2083:term3"]) });
  if (!r.ok) return res.status(502).json({ error: "Database error" });
  const list = (await r.json()).result || [];
  const out = {};
  for (let i = 0; i < list.length; i += 2) out[list[i]] = JSON.parse(list[i + 1]);
  res.status(200).json(out);
};
