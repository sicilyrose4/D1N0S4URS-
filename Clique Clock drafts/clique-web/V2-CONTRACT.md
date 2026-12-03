# Clique v2 web: how the pieces fit

Plain HTML/CSS/JS in `web/`, no framework, no build step, no new dependencies. Look: style C (dark, lime `--lime`, gold, LED dot digits, glass). Reuse `web/styles.css` tokens and classes (`.btn`, `.glass`, `.press`, `.tf`, `.progress`, `.led`, `.kicker`, `--spring`, `--lime`, `--lime-ink`, `--sub`, `--muted`, `--line`, `--red`). Don't edit `styles.css` or `app.js`; each module owns its own JS + CSS file.

Files:
- `app.js` + `styles.css` (core, owned by the lead): state, server, nav tabs, onboarding, home, ringing, settings.
- `editor.js` + `editor.css`: alarm editor + sound drawer + `CQSounds`.
- `schedule.js` + `schedule.css`: schedule tab + day overlay.
Load order in index.html: config.js, sounds/editor.js, schedule.js, app.js (app.js boots last, so modules only define globals at load).

## Server (migration 7). All calls go through `CQ.rpc(fn, args)` which adds p_device/p_secret.
- `cc_team_state({p_team})` → `{team:{id,name,code,logo}, me:{key, role}, members:[{id (person key), ids, first, last, role}], alarms:[{id,title,hour,minute,days:int[] (0=Sun), dates:"YYYY-MM-DD"[], paused:"YYYY-MM-DD"[], location, rings, muted: device uuid[], sound, tz, set_by, updated_at, last, next, ring:{id,at,ended,wakes:[{id,at}]}|null}], now}`
- role: "owner" | "editor" | "member". Owner and editors edit alarms.
- `cc_save_alarm({p_team, p_alarm (uuid or null), p_title, p_hour, p_minute, p_days, p_dates, p_location, p_rings, p_ring_me, p_sound, p_tz, p_ring_for})` → alarm id. `p_ring_for` (migration 10): person keys (`members[].id`) the alarm rings for; the server mutes every other device on the team. Null keeps the current list. Send `p_ring_me: null` when sending `p_ring_for`. A weekly alarm has days and empty dates; a once/calendar alarm has dates and empty days.
- `cc_delete_alarm({p_team, p_alarm})`, `cc_pause_alarm({p_team, p_alarm, p_day: "YYYY-MM-DD", p_paused: bool})`
- `cc_ring_history({p_team, p_day})` → `[{alarm_id, title, at, ended, wakes:[{id, first, last, at}]}]`
- `cc_add_sound({p_team, p_name, p_data: "data:audio/...;base64,..."})` → id (≤ 1.6M chars). `cc_list_sounds({p_team})` → `[{id,name,set_by}]`. `cc_get_sound({p_team, p_sound})` → data URL.
- Sound refs on an alarm: `"default:<id>"` or `"custom:<uuid>"`.

## Core globals (from app.js, available after load)
`window.CQ`:
- `rpc(fn, args)` → Promise
- `st` (getter) → current cc_team_state or null; `team` (getter) → current team summary
- `canEdit()` → bool (owner/editor); `myDeviceIds()` → device ids of me on this team
- `variant` → "a" or "b" (A/B test build, from `?v=b`, remembered)
- `now()` → ms, server-corrected
- `refresh()` → Promise: reload team state, re-render the visible tab
- `toast(msg)`, `haptic()`, `esc(str)`, `led(str, dotSize, gap)` (str: digits, ":", A, P, M, space)
- `confirmSheet({title, message, action, destructive})` → Promise<bool> (iOS style action sheet)
- `occursOn(alarm, "YYYY-MM-DD")` → bool (weekly day or listed date, ignoring paused); `isPaused(alarm, ymd)`; `ymd(Date)`; `fmtTime(h, m)` → "6:30 AM"; `daysText(alarm)` → "Weekdays", "Every day", "Mon, Wed", "Dec 4"...
- `root` → the `#app` element. `RM` → prefers-reduced-motion.

## Module globals
- `window.CQEditor.open({alarm, date, onClose})`: full-screen layer over the app. `alarm` null = new. `date` "YYYY-MM-DD": the day it was opened from (preselects Once on that date for new alarms; for editing a repeating alarm from a day it asks "This one only" / "All future ones"). After saving: "Alarm set" screen, then `CQ.refresh()` and close.
- `window.CQEditor.quick({alarm, date, onClose})` (round 5): one-page bottom sheet to edit an existing alarm (pencil on Home, tap or Edit on Schedule). New alarms keep `open()`.
- `window.CQSounds`: `list` `[{ref, name, genre, sub}]` (first is `default:bell` = `ring.wav`), `name(ref)` → label, `url(ref)` → Promise<string> playable by `<audio loop>` (defaults rendered once to WAV and cached; custom fetched with cc_get_sound), `preview(ref, btn)`, `stop()`.
- `window.CQSchedule`: `html()` → markup for the Schedule tab body, `mount(el)` after insert, `update(el)` after each 2 s state poll (must not re-render if nothing changed).

## A/B
- A: editor steps Time → Day → Details; ringing choice is one segmented row "Rings for: Everyone / Everyone but me / No one" (No one = info only, an event).
- B: editor steps Day → Time → Details; two toggles "Rings" and "Ring me too".

## Round 5 (Dec 3)
- Ringing choice, A: segmented Alarm | Reminder, then (Alarm) a "Rings for" row with stacked faces that opens a people drawer (radio on the left, everyone by default). B: the two switches stay.
- See PLAN-round5.md for the full list.
