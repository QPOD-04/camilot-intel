// Shared helpers for the reader poll API. Votes live in Supabase, reached only through two locked-down database functions.
import crypto from "node:crypto";

export const cfg = () => {
  const { SUPABASE_URL, SUPABASE_KEY, POLL_SECRET, VOTER_SALT } = process.env;
  return SUPABASE_URL && SUPABASE_KEY && POLL_SECRET && VOTER_SALT ? { url: SUPABASE_URL.replace(/\/$/, ""), key: SUPABASE_KEY, secret: POLL_SECRET, salt: VOTER_SALT } : null;
};

export const rpc = async (c, fn, args) => {
  const r = await fetch(`${c.url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: c.key, authorization: `Bearer ${c.key}`, "content-type": "application/json" },
    body: JSON.stringify(args)
  });
  if (!r.ok) throw new Error(`rpc ${fn} ${r.status}`);
  return r.json();
};

export const hmac = (salt, s) => crypto.createHmac("sha256", salt).update(s).digest("hex");
export const sha = s => crypto.createHash("sha256").update(s).digest("hex");
export const send = (res, code, body, cache) => {
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", cache || "no-store");
  res.status(code).send(JSON.stringify(body));
};

// Checks the reader's Supabase sign-in token and returns { id, email } or null.
export const getUser = async (c, req) => {
  const m = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(String(req.headers.authorization || ""));
  if (!m) return null;
  const r = await fetch(`${c.url}/auth/v1/user`, { headers: { apikey: c.key, authorization: `Bearer ${m[1]}` } });
  if (!r.ok) return null;
  const u = await r.json();
  return u && u.id ? { id: u.id, email: u.email || "" } : null;
};

export const sameSite = req => {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "";
  try { return new URL(req.headers.origin || "").host === host; } catch (e) { return false; }
};
