// GET /api/poll?ids=001,005  ->  { counts: { "001": { yes, no } } }
import { cfg, rpc, send } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "method" });
  const c = cfg();
  if (!c) return send(res, 503, { error: "closed" });
  const ids = String(req.query.ids || "").split(",").filter(x => /^\d{3}$/.test(x)).slice(0, 40);
  if (!ids.length) return send(res, 400, { error: "bad" });
  try {
    const rows = await rpc(c, "camilot_counts", { p_ids: ids });
    const counts = {};
    for (const id of ids) counts[id] = { yes: 0, no: 0 };
    for (const r of rows) counts[r.forecast_id] = { yes: r.yes, no: r.no };
    return send(res, 200, { counts }, "public, s-maxage=20, stale-while-revalidate=60");
  } catch (e) {
    return send(res, 502, { error: "upstream" });
  }
}
