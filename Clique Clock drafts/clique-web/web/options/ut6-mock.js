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
  if (scene === "owner") team.owner_from = "Gunnar Hale"; // r11: preview the new-owner heads-up
  const reg = scene !== "name";
  localStorage.setItem("cc2", JSON.stringify({ x: "1", id: ME, secret: "x", first: reg ? "Nathan" : "", last: reg ? "Wituk" : "", team: "t1", screen: reg ? "main" : "name", stack: reg ? [] : ["welcome"], registered: reg, tab: "home", variant: "a" }));
  sessionStorage.removeItem("ccDismissed");
  const real = window.fetch.bind(window);
  window.fetch = async (url, o) => {
    const u = String(url);
    if (!/supabase\.co/.test(u)) return real(url, o);
    const fn = u.split("/").pop();
    // r10: remember edits in this tab, so the preview shows them (sound colour, Silent, deletes, removed days)
    let b = {}; try { b = JSON.parse(o?.body || "{}"); } catch {}
    const ok = (v) => new Response(v === undefined ? "" : JSON.stringify(v), { status: 200 });
    const lk = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
    const nextOf = (a) => { for (let d = 0; d < 400; d++) { const x = new Date(today); x.setDate(x.getDate() + d); x.setHours(a.hour, a.minute, 0, 0); const k = lk(x);
      if (x > new Date() && ((a.dates || []).includes(k) || (a.days || []).includes(x.getDay())) && !(a.paused || []).includes(k)) return x.toISOString(); } return null; };
    const al = alarms.find((a) => a.id === b.p_alarm);
    if (fn === "cc_save_alarm") {
      const a = al || { id: "a" + Date.now(), last: null, muted: [], paused: [], removed: [] }; if (!al) alarms.push(a);
      Object.assign(a, { title: b.p_title, hour: b.p_hour, minute: b.p_minute, days: b.p_days ?? a.days ?? [], dates: b.p_dates ?? a.dates ?? [],
        location: b.p_location ?? a.location ?? "", rings: b.p_rings ?? a.rings ?? true, sound: b.p_sound ?? a.sound ?? "default:bell" });
      a.next = nextOf(a); return ok(a.id);
    }
    if (fn === "cc_owner_seen") { team.owner_from = null; return ok(); }
    if (fn === "cc_delete_alarm") { if (al) alarms.splice(alarms.indexOf(al), 1); return ok(); }
    if ((fn === "cc_pause_alarm" || fn === "cc_remove_day") && al) {
      const on = fn === "cc_pause_alarm" ? b.p_paused : b.p_removed, set = (k) => { a2 = new Set(al[k] || []); on ? a2.add(b.p_day) : a2.delete(b.p_day); al[k] = [...a2]; }; let a2;
      set("paused"); if (fn === "cc_remove_day") set("removed");
      al.next = nextOf(al); return ok();
    }
    const body = fn === "cc_my_teams" ? [team] : fn === "cc_team_state" ? { now: new Date().toISOString(), me: { role: "owner" }, members, alarms } : null;
    return new Response(body ? JSON.stringify(body) : "", { status: 200 });
  };
})();
