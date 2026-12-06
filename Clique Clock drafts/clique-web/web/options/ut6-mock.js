// Round 6 user-testing mockups: runs the real app with fake data. Nothing reaches the server.
// Page: ut6.html#<scene>.<change>.<option>  e.g. #editor.time.1
(() => {
  const ME = "me-device";
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const at = (d, h, m) => { const x = new Date(today); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.toISOString(); };
  const ymd = (d) => { const x = new Date(today); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
  const members = [
    { id: "p1", first: "Nathan", last: "Wituk", role: "owner", ids: [ME] },
    { id: "p2", first: "Gunnar", last: "Hale", role: "member", ids: ["d2"] },
    { id: "p3", first: "Kat", last: "Rivera", role: "member", ids: ["d3"] },
    { id: "p4", first: "Bryce", last: "Lee", role: "member", ids: ["d4"] },
  ];
  const alarms = [
    { id: "a1", title: "Morning PT", hour: 5, minute: 30, days: [1, 2, 3, 4, 5], dates: [], next: at(1, 5, 30), last: null, rings: true, sound: "default:bell", muted: [], paused: [], location: "" },
    { id: "a2", title: "Lab", hour: 8, minute: 0, days: [], dates: [ymd(2)], next: at(2, 8, 0), last: null, rings: true, sound: "default:bell", muted: [], paused: [], location: "" },
  ];
  const team = { id: "t1", name: "Keyworks", code: "B6TYLP", role: "owner", members: 4 };
  const scene = (location.hash.slice(1).split(".")[0]) || "home";
  if (scene === "ring") { // Morning PT rang 70 s ago; Kat and Bryce are up; Nathan (this phone) is still ringing
    const t0 = Date.now() - 70e3, a = alarms[0], d = new Date(t0);
    Object.assign(a, { hour: d.getHours(), minute: d.getMinutes(), last: new Date(t0).toISOString(),
      ring: { at: new Date(t0).toISOString(), ended: false, wakes: [["p3", 9.4], ["p4", 41.2]].map(([id, s]) => ({ id, at: new Date(t0 + s * 1e3).toISOString() })) } });
  }
  const reg = scene !== "name";
  localStorage.setItem("cc2", JSON.stringify({ x: "1", id: ME, secret: "x", first: reg ? "Nathan" : "", last: reg ? "Wituk" : "", team: "t1", screen: reg ? "main" : "name", stack: reg ? [] : ["welcome"], registered: reg, tab: "home", variant: "a" }));
  sessionStorage.removeItem("ccDismissed");
  const real = window.fetch.bind(window);
  window.fetch = async (url, o) => {
    const u = String(url);
    if (!/supabase\.co/.test(u)) return real(url, o);
    const fn = u.split("/").pop();
    const body = fn === "cc_my_teams" ? [team] : fn === "cc_team_state" ? { now: new Date().toISOString(), me: { role: "owner" }, members, alarms } : null;
    return new Response(body ? JSON.stringify(body) : "", { status: 200 });
  };
})();
