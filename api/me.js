// The signed-in reader's own account.
// GET -> { email, name, votes: [{ id, v, at }] }   POST { name } -> set display name   DELETE { confirm: "DELETE" } -> delete account and votes
import { cfg, rpc, send, getUser, sameSite } from "./_lib.js";

export default async function handler(req, res) {
  const c = cfg();
  if (!c) return send(res, 503, { error: "closed" });
  if (req.method !== "GET" && !sameSite(req)) return send(res, 403, { error: "origin" });
  let user;
  try { user = await getUser(c, req); } catch (e) { return send(res, 502, { error: "upstream" }); }
  if (!user) return send(res, 401, { error: "signin" });
  const b = typeof req.body === "object" && req.body ? req.body : {};
  try {
    if (req.method === "GET") {
      const r = await rpc(c, "camilot_me", { p_secret: c.secret, p_user: user.id });
      if (r.error) return send(res, 400, r);
      return send(res, 200, { email: user.email, name: r.name, votes: r.votes });
    }
    if (req.method === "POST") {
      const name = String(b.name || "").replace(/[\u0000-\u001f<>]/g, "").trim();
      const r = await rpc(c, "camilot_set_name", { p_secret: c.secret, p_user: user.id, p_name: name });
      return send(res, r.error ? 400 : 200, r);
    }
    if (req.method === "DELETE") {
      if (b.confirm !== "DELETE") return send(res, 400, { error: "confirm" });
      const r = await rpc(c, "camilot_delete_account", { p_secret: c.secret, p_user: user.id });
      return send(res, r.error ? 400 : 200, r);
    }
    return send(res, 405, { error: "method" });
  } catch (e) {
    return send(res, 502, { error: "upstream" });
  }
}
