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
