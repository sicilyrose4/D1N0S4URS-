// Clique push: an owner/editor's phone calls this after "ring now" or after saving an alarm.
// It checks the caller (cc_push_targets, service role) and sends an APNs push to the team's iPhones.
// Secrets (set by Nathan, never in the repo): APNS_KEY_ID, APNS_TEAM_ID, APNS_P8 (the .p8 file text), APNS_BUNDLE.
// APNS_HOST defaults to production (TestFlight and App Store builds); use api.sandbox.push.apple.com for Xcode debug builds.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const env = (k: string) => Deno.env.get(k) ?? "";

let jwt = { token: "", at: 0 };
async function apnsToken(): Promise<string> {
  if (jwt.token && Date.now() - jwt.at < 40 * 60e3) return jwt.token; // Apple wants a new one at most every 20-60 min
  const pem = env("APNS_P8").replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
  const head = `${b64({ alg: "ES256", kid: env("APNS_KEY_ID") })}.${b64({ iss: env("APNS_TEAM_ID"), iat: Math.floor(Date.now() / 1000) })}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head)));
  jwt = { token: `${head}.${btoa(String.fromCharCode(...sig)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")}`, at: Date.now() };
  return jwt.token;
}

const hm = (h: number, m: number) => `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const { device, secret, team, alarm, kind } = await req.json();
    if (!["ring", "alarm"].includes(kind)) return json({ error: "bad kind" }, 400);
    const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/cc_push_targets`, {
      method: "POST",
      headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), Authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_device: device, p_secret: secret, p_team: team, p_alarm: alarm, p_kind: kind }),
    });
    if (!r.ok) return json({ error: (await r.json().catch(() => ({}))).message || "not allowed" }, 403);
    const t = await r.json();
    if (!env("APNS_P8")) return json({ sent: 0, note: "push not set up yet" });
    const body = kind === "ring"
      ? { aps: { alert: { title: t.title, body: `${t.team} is ringing. Slide to stop.` }, sound: "default", "interruption-level": "time-sensitive" }, alarm, team }
      : { aps: { alert: { title: t.team, body: `${t.who} set ${t.title} for ${hm(t.hour, t.minute)}.` }, sound: "default" }, alarm, team, refresh: true };
    const host = env("APNS_HOST") || "api.push.apple.com", tok = await apnsToken();
    const res = await Promise.all((t.tokens as string[]).map((d) => fetch(`https://${host}/3/device/${d}`, {
      method: "POST",
      headers: { authorization: `bearer ${tok}`, "apns-topic": env("APNS_BUNDLE") || "edu.ixd415.TeamAlarm", "apns-push-type": "alert", "apns-priority": "10" },
      body: JSON.stringify(body),
    }).then((x) => x.status).catch(() => 0)));
    return json({ sent: res.filter((s) => s === 200).length, of: res.length });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
