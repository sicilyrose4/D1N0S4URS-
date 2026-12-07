"""End-to-end check of the Clique Clock database functions (teams v2). Run: python3 test_flow.py
Uses throwaway devices and teams, and cleans up by deleting the teams it made."""
import json, uuid, urllib.request, secrets, os, datetime
from zoneinfo import ZoneInfo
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

def fails(fn, why, contains=None, **args):
    try: rpc(fn, **args)
    except RuntimeError as e:
        assert contains is None or contains in str(e), e
        return
    raise SystemExit(f"should have failed: {why}")

def device(): return dict(p_device=str(uuid.uuid4()), p_secret=secrets.token_hex(16))
cleanup = []  # (owner device, team id)

# register: name filter and allowed characters
owner, mem = device(), device()
fails("cc_register", "bad word name", "different name", **owner, p_first="Shit", p_last="Head")
fails("cc_register", "hidden slur", "different name", **owner, p_first="Xxfaggotxx", p_last="")
fails("cc_register", "digits in name", **owner, p_first="R2D2", p_last="")
for first in ("Anne-Marie", "José", "Mary Kate"): rpc("cc_register", **owner, p_first=first, p_last="O'Neil")
rpc("cc_register", **owner, p_first="Test", p_last="Owner")
rpc("cc_register", **mem, p_first="Test", p_last="Member")
fails("cc_create_team", "bad team name", "different name", **owner, p_name="Fuck Mornings")

# create -> owner, join -> member
team = rpc("cc_create_team", **owner, p_name="Test Team"); tid = team["id"]; cleanup.append((owner, tid))
assert len(team["code"]) == 6
prev = rpc("cc_preview_team", **mem, p_code=team["code"].lower())
assert prev["name"] == "Test Team" and prev["owner"] == "Test Owner" and prev["members"] == 1, prev
rpc("cc_join_team", **mem, p_code=team["code"])
st = rpc("cc_team_state", **mem, p_team=tid)
assert st["me"]["role"] == "member" and {m["role"] for m in st["members"]} == {"owner", "member"}, st
mem_key = st["me"]["key"]

# member can't save; owner saves a weekly and a dated alarm; info-only can't ring
fails("cc_save_alarm", "member saved alarm", **mem, p_team=tid, p_alarm=None, p_title="x", p_hour=1, p_minute=0, p_days=[1])
weekly = rpc("cc_save_alarm", **owner, p_team=tid, p_alarm=None, p_title="Lift", p_hour=5, p_minute=30, p_days=[1, 3, 3],
             p_location="Gym")
dated = rpc("cc_save_alarm", **owner, p_team=tid, p_alarm=None, p_title="Meet", p_hour=7, p_minute=0,
            p_dates=["2027-01-05", "2027-02-01"], p_rings=False)
fails("cc_save_alarm", "no days or dates", **owner, p_team=tid, p_alarm=None, p_title="x", p_hour=1, p_minute=0, p_days=[])
fails("cc_save_alarm", "bad day", **owner, p_team=tid, p_alarm=None, p_title="x", p_hour=1, p_minute=0, p_days=[7])
fails("cc_ring_now", "info-only rang", "info only", **owner, p_team=tid, p_alarm=dated)
al = {a["id"]: a for a in rpc("cc_team_state", **owner, p_team=tid)["alarms"]}
assert al[weekly]["days"] == [1, 3] and al[weekly]["next"] and al[weekly]["last"] and al[weekly]["set_by"] == "Test Owner", al[weekly]
assert al[dated]["last"] is None and al[dated]["next"].startswith("2027-01-05"), al[dated]

# promote member to editor; editor saves, pauses, deletes
fails("cc_set_role", "member changed roles", **mem, p_team=tid, p_person=mem_key, p_role="editor")
rpc("cc_set_role", **owner, p_team=tid, p_person=mem_key, p_role="editor")
extra = rpc("cc_save_alarm", **mem, p_team=tid, p_alarm=None, p_title="Extra", p_hour=9, p_minute=15, p_days=[0, 6])
rpc("cc_save_alarm", **mem, p_team=tid, p_alarm=extra, p_title="Extra 2", p_hour=9, p_minute=20, p_days=[0])
day = datetime.date(2030, 1, 6)  # a Sunday
rpc("cc_pause_alarm", **mem, p_team=tid, p_alarm=extra, p_day=str(day), p_paused=True)
a = next(a for a in rpc("cc_team_state", **mem, p_team=tid)["alarms"] if a["id"] == extra)
assert a["title"] == "Extra 2" and a["paused"] == [str(day)], a
# r10: remove one day (also paused, so it never rings); bring it back; members can't
day2 = datetime.date(2030, 1, 13)
rpc("cc_remove_day", **mem, p_team=tid, p_alarm=extra, p_day=str(day2), p_removed=True)
a = next(a for a in rpc("cc_team_state", **mem, p_team=tid)["alarms"] if a["id"] == extra)
assert a["removed"] == [str(day2)] and str(day2) in a["paused"], a
rpc("cc_remove_day", **mem, p_team=tid, p_alarm=extra, p_day=str(day2), p_removed=False)
a = next(a for a in rpc("cc_team_state", **mem, p_team=tid)["alarms"] if a["id"] == extra)
assert a["removed"] == [] and a["paused"] == [str(day)], a
rpc("cc_delete_alarm", **mem, p_team=tid, p_alarm=extra)
assert all(a["id"] != extra for a in rpc("cc_team_state", **mem, p_team=tid)["alarms"])

# ring now + I'm up on one alarm; ring for me off; end ring; history
rpc("cc_ring_now", **owner, p_team=tid, p_alarm=weekly)
fails("cc_ring_now", "rang twice in a minute", "already", **owner, p_team=tid, p_alarm=weekly)
up = rpc("cc_im_up", **mem, p_team=tid, p_alarm=weekly)
assert up["rank"] == 1, up
fails("cc_im_up", "woke on a silent alarm", "No alarm", **mem, p_team=tid, p_alarm=dated)
rpc("cc_save_alarm", **mem, p_team=tid, p_alarm=weekly, p_title="Lift", p_hour=5, p_minute=30, p_ring_me=False)
al = {a["id"]: a for a in rpc("cc_team_state", **owner, p_team=tid)["alarms"]}
assert len(al[weekly]["ring"]["wakes"]) == 1 and al[dated]["ring"] is None, al

# "Rings for": editors pick exactly who it rings for (person keys); null keeps the list; Reminder keeps it too
own_key = rpc("cc_team_state", **owner, p_team=tid)["me"]["key"]
rpc("cc_save_alarm", **owner, p_team=tid, p_alarm=weekly, p_title="Lift", p_hour=5, p_minute=30, p_ring_for=[own_key])
mem_ids = next(m["ids"] for m in rpc("cc_team_state", **owner, p_team=tid)["members"] if m["id"] == mem_key)
muted = lambda: next(a for a in rpc("cc_team_state", **owner, p_team=tid)["alarms"] if a["id"] == weekly)["muted"]
assert set(mem_ids) <= set(muted()) and owner["p_device"] not in muted(), muted()
rpc("cc_save_alarm", **owner, p_team=tid, p_alarm=weekly, p_title="Lift", p_hour=5, p_minute=30, p_rings=False)  # Reminder, list kept
assert set(mem_ids) <= set(muted())
rpc("cc_save_alarm", **owner, p_team=tid, p_alarm=weekly, p_title="Lift", p_hour=5, p_minute=30, p_rings=True, p_ring_for=[own_key, mem_key])
assert muted() == [], muted()
fails("cc_save_alarm", "null in ring list", **owner, p_team=tid, p_alarm=weekly, p_title="Lift", p_hour=5, p_minute=30, p_ring_for=[None])
assert al[weekly]["muted"] == [mem["p_device"]] and al[weekly]["location"] == "Gym", al[weekly]
rpc("cc_end_ring", **mem, p_team=tid, p_alarm=weekly)
assert rpc("cc_team_state", **owner, p_team=tid)["alarms"][0]["ring"]["ended"] is not None
fails("cc_im_up", "woke on an ended ring", "No alarm", **owner, p_team=tid, p_alarm=weekly)
today = datetime.datetime.now(ZoneInfo("America/Chicago")).date()
hist = rpc("cc_ring_history", **mem, p_team=tid, p_day=str(today))
assert len(hist) == 1 and hist[0]["alarm_id"] == weekly and hist[0]["wakes"][0]["first"] == "Test", hist

# sounds
snd = rpc("cc_add_sound", **owner, p_team=tid, p_name="Horn", p_data="data:audio/mp4;base64,AAAA")
fails("cc_add_sound", "junk sound", **owner, p_team=tid, p_name="Bad", p_data="data:text/html;base64,PHNjcmlwdD4=")
assert rpc("cc_list_sounds", **mem, p_team=tid) == [{"id": snd, "name": "Horn", "set_by": "Test Owner"}]
assert rpc("cc_get_sound", **mem, p_team=tid, p_sound=snd) == "data:audio/mp4;base64,AAAA"
rpc("cc_save_alarm", **owner, p_team=tid, p_alarm=weekly, p_title="Lift", p_hour=5, p_minute=30, p_sound=f"custom:{snd}")
fails("cc_save_alarm", "sound from nowhere", **owner, p_team=tid, p_alarm=weekly, p_title="Lift", p_hour=5, p_minute=30,
      p_sound=f"custom:{uuid.uuid4()}")

# owner can't leave while others are there; transfer, then old owner leaves
fails("cc_leave_team", "owner left", "owner first", **owner, p_team=tid)
rpc("cc_set_role", **owner, p_team=tid, p_person=mem_key, p_role="owner")
assert rpc("cc_my_teams", **owner)[0]["role"] == "editor"
rpc("cc_leave_team", **owner, p_team=tid)
mt = rpc("cc_my_teams", **mem)
assert mt[0]["role"] == "owner" and mt[0]["members"] == 1 and mt[0]["alarms"] == 2, mt
cleanup[0] = (mem, tid)

# wrong secret and direct table access must fail
fails("cc_my_teams", "bad secret", p_device=owner["p_device"], p_secret="wrong" * 5)
for table in ("cc_devices", "cc_alarms", "cc_sounds"):
    req = urllib.request.Request(f"{URL}/rest/v1/{table}?select=*", headers={"apikey": KEY, "Authorization": f"Bearer {KEY}"})
    try: rows = json.loads(urllib.request.urlopen(req).read()); assert rows == [], f"{table} readable!"
    except urllib.error.HTTPError: pass

# logo: owner only, validated
fails("cc_set_logo", "non-owner set logo", **owner, p_team=tid, p_logo=None)
tiny = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=="
rpc("cc_set_logo", **mem, p_team=tid, p_logo=tiny)
assert rpc("cc_team_state", **mem, p_team=tid)["team"]["logo"] == tiny
fails("cc_set_logo", "bad logo", **mem, p_team=tid, p_logo="javascript:alert(1)")

# same person on two devices shows once and shares the owner role
mem2 = device()
rpc("cc_register", **mem2, p_first="test", p_last=" member ")
rpc("cc_join_team", **mem2, p_code=team["code"])
st = rpc("cc_team_state", **mem2, p_team=tid)
assert len(st["members"]) == 1 and len(st["members"][0]["ids"]) == 2, st["members"]
# ...but a phone that only copies the owner's name gets no owner rights (roles belong to the phone)
assert st["me"]["role"] == "member", st["me"]
fails("cc_delete_team", "same-name phone deleted team", **mem2, p_team=tid)
# the owner can remove a person (all their phones but the owner's own)
ghost = device(); rpc("cc_register", **ghost, p_first="Ghost", p_last="")
rpc("cc_join_team", **ghost, p_code=team["code"])
fails("cc_remove_member", "member removed someone", **mem2, p_team=tid, p_person="ghost")
rpc("cc_remove_member", **mem, p_team=tid, p_person="ghost")
assert not any(m["id"] == "ghost" for m in rpc("cc_team_state", **mem, p_team=tid)["members"])
fails("cc_set_push_token", "junk push token", **mem, p_token="not-a-token")
rpc("cc_set_push_token", **mem, p_token="ab" * 32)

# wrong codes are throttled after 15 tries
for i in range(15): rpc("cc_preview_team", **owner, p_code="ZZZZZ" + "23456789ABCDEFGHJ"[i])
fails("cc_preview_team", "no throttle", "Too many", **owner, p_code="ZZZZZZ")

for who, t in cleanup: rpc("cc_delete_team", **who, p_team=t)
assert rpc("cc_my_teams", **mem) == []
print("All checks passed. Team code was", team["code"])
