// Route Rush online service (Supabase Edge Function "apex-daily", verify_jwt off).
// The game is public and needs no key. Tables have RLS on with no policies, so this function is the only way in.
import { createClient } from "npm:@supabase/supabase-js@2";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS" };
const send = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
class Bad extends Error { constructor(m: string, public status = 400) { super(m); } }
const COURSE = /^g[0-9]{1,3}:(d-[0-9]{4}-[0-9]{2}-[0-9]{2}|p-[a-z]{3,16}|c-[a-z0-9-]{1,20})$/;
const NAME = /^[A-Za-z0-9_-]{3,16}$/;
const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("apex-daily:" + s)))).map((b) => b.toString(16).padStart(2, "0")).join("");
const course = (c: unknown) => { if (typeof c !== "string" || !COURSE.test(c)) throw new Bad("Unknown course"); return c; };
// deno-lint-ignore no-explicit-any
const ok = (r: { data: any; error: any }) => { if (r.error) { console.error(r.error); throw new Bad("Database error", 500); } return r.data; };

// A name belongs to the first device that uses it. The device keeps a random token; only its hash is stored.
async function driver(name: unknown, token: unknown) {
  if (typeof name !== "string" || !NAME.test(name)) throw new Bad("Names are 3-16 letters, numbers, _ or -");
  if (typeof token !== "string" || token.length < 24 || token.length > 100) throw new Bad("Missing driver token");
  const key = name.toLowerCase(), h = await sha(token);
  let p = ok(await db.from("apex_players").select("name_key,name,token_hash").eq("name_key", key).maybeSingle());
  if (!p) {
    const since = new Date(Date.now() - 3600e3).toISOString();
    const { count } = await db.from("apex_players").select("name_key", { count: "exact", head: true }).gte("created_at", since);
    if ((count ?? 0) > 300) throw new Bad("Too many new drivers right now. Try again later.", 429);
    await db.from("apex_players").insert({ name_key: key, name, token_hash: h });
    p = ok(await db.from("apex_players").select("name_key,name,token_hash").eq("name_key", key).maybeSingle());
  }
  if (!p || p.token_hash !== h) throw new Bad("That name is taken. Pick another.", 409);
  return p;
}
// Plausibility only: the trace must match the claimed time and never teleport or exceed the cars' limits.
function check(b64: string, ms: number) {
  let a: Uint8Array; try { a = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { throw new Bad("Unreadable run"); }
  const n = (a.length - 12) / 12; if (!Number.isInteger(n) || n < 100) throw new Bad("Unreadable run");
  if (Math.abs((n - 1) * 100 - ms) > 260) throw new Bad("Run length does not match its time");
  const v = new DataView(a.buffer); let dist = 0, jumps = 0;
  for (let i = 1; i < n; i++) { const o = 12 + i * 12, d = Math.hypot(v.getInt16(o, true), v.getInt16(o + 4, true)) / 50; if (d > 10.5) { jumps++; if (d > 260) throw new Bad("Run rejected"); } else dist += d; }
  if (jumps > 60 || dist < 2000 || dist / (ms / 1000) > 92) throw new Bad("Run rejected");
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const u = new URL(req.url), q = u.searchParams;
    if (req.method === "GET") {
      if (q.get("run")) {
        const id = q.get("run")!; if (!/^[0-9a-f-]{36}$/.test(id)) throw new Bad("Unknown run");
        const r = ok(await db.from("apex_runs").select("id,course,time_ms,car,paint,data,created_at,apex_players(name)").eq("id", id).maybeSingle());
        if (!r) throw new Bad("That run no longer exists", 404);
        const { apex_players, ...rest } = r; return send({ ...rest, name: apex_players.name });
      }
      const c = course(q.get("course"));
      const [board, recent] = await Promise.all([db.rpc("apex_board", { c, lim: 50 }), db.from("apex_runs").select("id,time_ms,car,paint,created_at,apex_players(name)").eq("course", c).order("created_at", { ascending: false }).limit(20)]);
      // deno-lint-ignore no-explicit-any
      return send({ board: ok(board), recent: ok(recent).map(({ apex_players, ...r }: any) => ({ ...r, name: apex_players.name })), now: Date.now() });
    }
    if (req.method !== "POST") throw new Bad("Method not allowed", 405);
    const text = await req.text(); if (text.length > 210000) throw new Bad("Run too large", 413);
    let b; try { b = JSON.parse(text); } catch { throw new Bad("Bad request"); }
    const p = await driver(b.name, b.token);
    if (b.action === "claim") return send({ name: p.name });
    if (b.action !== "submit") throw new Bad("Unknown action");
    const c = course(b.course), ms = b.time_ms;
    if (!Number.isInteger(ms) || ms < 15000 || ms > 1200000) throw new Bad("Bad time");
    if (!["apex", "gt"].includes(b.car) || !/^[0-9a-f]{6}$/.test(b.paint) || typeof b.data !== "string") throw new Bad("Bad run");
    const day = c.match(/:d-(.+)$/)?.[1];
    if (day) { const t = Date.parse(day + "T00:00:00Z"); if (!(t <= Date.now() + 60e3)) throw new Bad("That course is not open yet"); }
    check(b.data, ms);
    const { count } = await db.from("apex_runs").select("id", { count: "exact", head: true }).eq("name_key", p.name_key).gte("created_at", new Date(Date.now() - 600e3).toISOString());
    if ((count ?? 0) >= 30) throw new Bad("Slow down: too many runs in ten minutes", 429);
    const r = ok(await db.from("apex_runs").insert({ course: c, name_key: p.name_key, time_ms: ms, car: b.car, paint: b.paint, data: b.data }).select("id").single());
    // keep each driver's best 3 and latest 7 runs per course
    const mine = ok(await db.from("apex_runs").select("id,time_ms,created_at").eq("course", c).eq("name_key", p.name_key).order("created_at", { ascending: false }));
    if (mine.length > 10) {
      // deno-lint-ignore no-explicit-any
      const keep = new Set([...mine.slice(0, 7), ...[...mine].sort((x: any, y: any) => x.time_ms - y.time_ms).slice(0, 3)].map((x: any) => x.id));
      // deno-lint-ignore no-explicit-any
      const drop = mine.filter((x: any) => !keep.has(x.id)).map((x: any) => x.id); if (drop.length) await db.from("apex_runs").delete().in("id", drop);
    }
    const board = ok(await db.rpc("apex_board", { c, lim: 50 }));
    // deno-lint-ignore no-explicit-any
    const rank = board.findIndex((x: any) => x.name === p.name) + 1;
    return send({ id: r.id, rank: rank || null, board });
  } catch (e) { if (e instanceof Bad) return send({ error: e.message }, e.status); console.error(e); return send({ error: "Server error" }, 500); }
});
