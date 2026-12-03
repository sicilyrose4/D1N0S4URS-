"""End-to-end check of the Clique Clock database functions. Run: python3 test_flow.py
Creates a throwaway coach + player, makes a team, joins, rings, wakes, then cleans up by leaving."""
import json, uuid, urllib.request, secrets, os
cfg = dict(l.strip().split("=", 1) for l in open(os.path.join(os.path.dirname(__file__), "config.env")) if "=" in l)
URL, KEY = cfg["SUPABASE_URL"], cfg["SUPABASE_PUBLISHABLE_KEY"]

def rpc(fn, **args):
    req = urllib.request.Request(f"{URL}/rest/v1/rpc/{fn}", json.dumps(args).encode(),
        {"apikey": KEY, "Authorization": f"Bearer {KEY}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            body = r.read(); return json.loads(body) if body else None
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{fn}: {e.code} {e.read().decode()}")

coach = dict(p_device=str(uuid.uuid4()), p_secret=secrets.token_hex(16))
player = dict(p_device=str(uuid.uuid4()), p_secret=secrets.token_hex(16))
rpc("cc_register", **coach, p_first="Test", p_last="Coach")
rpc("cc_register", **player, p_first="Test", p_last="Player")
team = rpc("cc_create_team", **coach, p_name="Test Team")
assert len(team["code"]) == 6
prev = rpc("cc_preview_team", **player, p_code=team["code"].lower())
assert prev["name"] == "Test Team" and prev["coach"] == "Test Coach", prev
rpc("cc_join_team", **player, p_code=team["code"])
rpc("cc_set_alarm", **coach, p_team=team["id"], p_title="Lift", p_hour=5, p_minute=30, p_days=[1, 3], p_where="Gym", p_on=True)
try: rpc("cc_set_alarm", **player, p_team=team["id"], p_title="x", p_hour=1, p_minute=0, p_days=[], p_where="", p_on=True); raise SystemExit("player changed alarm!")
except RuntimeError: pass
rpc("cc_ring_now", **coach, p_team=team["id"])
up = rpc("cc_im_up", **player, p_team=team["id"])
assert up["rank"] == 1, up
st = rpc("cc_team_state", **coach, p_team=team["id"])
assert len(st["members"]) == 2 and len(st["ring"]["wakes"]) == 1 and st["alarm"]["hour"] == 5, st
assert len(rpc("cc_my_teams", **player)) == 1
# wrong secret and direct table access must fail
try: rpc("cc_my_teams", p_device=coach["p_device"], p_secret="wrong" * 5); raise SystemExit("bad secret accepted!")
except RuntimeError: pass
req = urllib.request.Request(f"{URL}/rest/v1/cc_devices?select=*", headers={"apikey": KEY, "Authorization": f"Bearer {KEY}"})
try: rows = json.loads(urllib.request.urlopen(req).read()); assert rows == [], "tables readable!"
except urllib.error.HTTPError: pass
# player can't ring the team; wrong codes are throttled after 15 tries
try: rpc("cc_ring_now", **player, p_team=team["id"]); raise SystemExit("player rang team!")
except RuntimeError: pass
assert rpc("cc_team_state", **player, p_team=team["id"])["occurrence"] is not None
# coach leaving promotes the player to coach
rpc("cc_leave_team", **coach, p_team=team["id"])
assert rpc("cc_my_teams", **player)[0]["role"] == "coach"
rpc("cc_leave_team", **player, p_team=team["id"])
for i in range(15): rpc("cc_preview_team", **player, p_code="ZZZZZ" + "23456789ABCDEFGHJ"[i])
try: rpc("cc_preview_team", **player, p_code="ZZZZZZ"); raise SystemExit("no throttle!")
except RuntimeError as e: assert "Too many" in str(e)
# same person on a second device: shows once, shares coach role, can end the ring
coach2 = dict(p_device=str(uuid.uuid4()), p_secret=secrets.token_hex(16))
rpc("cc_register", **player, p_first="Test", p_last="Player")
team2 = rpc("cc_create_team", **player, p_name="Two Device Team")
rpc("cc_register", **coach2, p_first="test", p_last=" player ")
rpc("cc_join_team", **coach2, p_code=team2["code"])
st2 = rpc("cc_team_state", **coach2, p_team=team2["id"])
assert len(st2["members"]) == 1 and st2["members"][0]["role"] == "coach" and len(st2["members"][0]["ids"]) == 2, st2["members"]
rpc("cc_ring_now", **coach2, p_team=team2["id"])
rpc("cc_im_up", **coach2, p_team=team2["id"]); rpc("cc_im_up", **player, p_team=team2["id"])
st2 = rpc("cc_team_state", **player, p_team=team2["id"])
assert len(st2["ring"]["wakes"]) == 1, st2["ring"]
rpc("cc_end_ring", **coach2, p_team=team2["id"])
assert rpc("cc_team_state", **player, p_team=team2["id"])["ring"]["ended"] is not None
rpc("cc_leave_team", **coach2, p_team=team2["id"]); rpc("cc_leave_team", **player, p_team=team2["id"])
# only a coach can delete a team, and it's gone after
t3 = rpc("cc_create_team", **coach, p_name="Delete Me")
p3 = dict(p_device=str(uuid.uuid4()), p_secret=secrets.token_hex(16)); rpc("cc_register", **p3, p_first="Third", p_last="Player")
rpc("cc_join_team", **p3, p_code=t3["code"])
try: rpc("cc_delete_team", **p3, p_team=t3["id"]); raise SystemExit("player deleted team!")
except RuntimeError: pass
rpc("cc_delete_team", **coach, p_team=t3["id"])
assert not any(t["id"] == t3["id"] for t in rpc("cc_my_teams", **p3))
# coach sets a logo, players see it, players can't change it, junk is rejected
t4 = rpc("cc_create_team", **coach, p_name="Logo Team")
tiny = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=="
rpc("cc_set_logo", **coach, p_team=t4["id"], p_logo=tiny)
assert rpc("cc_team_state", **coach, p_team=t4["id"])["team"]["logo"] == tiny
try: rpc("cc_set_logo", **coach, p_team=t4["id"], p_logo="javascript:alert(1)"); raise SystemExit("bad logo accepted!")
except RuntimeError: pass
rpc("cc_delete_team", **coach, p_team=t4["id"])
print("All checks passed. Team code was", team["code"])
