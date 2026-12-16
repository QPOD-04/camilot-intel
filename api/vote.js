// POST /api/vote  { id, v: "yes"|"no", day, nonce, t, website }  with the reader's sign-in token.
// Guards against vote stuffing: sign-in required, same-site origin only, honeypot field, minimum read time,
// a small proof of work per vote, one vote per account per forecast (changeable),
// and per-network caps enforced inside the database (20 new votes per forecast a day, 60 votes an hour).
import { cfg, rpc, hmac, sha, send, getUser, sameSite } from "./_lib.js";

const okWork = (seed, nonce) => { const h = sha(`${seed}:${nonce}`); return h.startsWith("000") && h.charCodeAt(3) < 52; };

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  const c = cfg();
  if (!c) return send(res, 503, { error: "closed" });
  if (!sameSite(req)) return send(res, 403, { error: "origin" });
  const b = typeof req.body === "object" && req.body ? req.body : {};
  const { id, v, day, nonce, t, website } = b;
  if (website) return send(res, 400, { error: "bad" });
  if (!/^\d{3}$/.test(String(id)) || !["yes", "no"].includes(v)) return send(res, 400, { error: "bad" });
  if (!(Number.isInteger(nonce) && nonce >= 0 && nonce < 1e8) || !(Number(t) >= 1500)) return send(res, 400, { error: "bad" });
  let user;
  try { user = await getUser(c, req); } catch (e) { return send(res, 502, { error: "upstream" }); }
  if (!user) return send(res, 401, { error: "signin" });
  const today = new Date(), days = [-1, 0, 1].map(d => new Date(today.getTime() + d * 864e5).toISOString().slice(0, 10));
  if (!days.includes(day) || !okWork(`${id}:${v}:${user.id}:${day}`, nonce)) return send(res, 400, { error: "work" });
  const ip = String(req.headers["x-real-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0]).trim();
  if (!ip) return send(res, 400, { error: "bad" });
  try {
    const r = await rpc(c, "camilot_vote", { p_secret: c.secret, p_forecast: id, p_user: user.id, p_ip: hmac(c.salt, "i:" + ip), p_choice: v === "yes" });
    if (r && r.error) return send(res, r.error === "limit" ? 429 : 400, { error: r.error });
    return send(res, 200, { counts: { yes: r.yes, no: r.no } });
  } catch (e) {
    return send(res, 502, { error: "upstream" });
  }
}
