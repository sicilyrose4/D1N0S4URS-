# D1N0S4URS

> Rewrite this file every time the project changes. Last updated: 2026-12-09

Most up-to-date live prototype: https://clique-clock.vercel.app (the Clique web app)

- **Live analytics dashboard:** https://sicilyrose4.github.io/team-alarm-tasks/stats.html
- **Latest analytics snapshot:** [`analytics/latest.md`](analytics/latest.md)
- **All user testing:** [`User testing/`](User%20testing)
- **All prototypes:** [`Clique Clock drafts/`](Clique%20Clock%20drafts) (see [Prototypes](#prototypes) for which ones were tested)
- **Clique (newest app):** https://clique-clock.vercel.app, and its design review pages: https://clique-clock.vercel.app/options/
- **Instagram reel (posted 2026-11-24):** https://www.instagram.com/p/DgI4vuIh5hR/

## What we're designing
A shared alarm clock focused on team practices/games

The team's alarm keeps ringing until everyone is up, so teammates hold each other accountable. Players see who on the team is awake, and they can "flash" a sleeping teammate's phone to wake them up.

## Who we're designing for
Teens/young adult athletes who are part of a team, and the coaches that lead the teams.

## Where we are right now

- **Clique is our newest app.** It's a live web app (https://clique-clock.vercel.app) and an iPhone app (SwiftUI) on the same server. The iPhone app rings through silent mode. Version r11 went live on 2026-12-07.
- **Final round of user testing (12-07):** 18 people in 6 groups used the web app together on their own phones. Joining and ringing together worked; alarms saving for tomorrow, a hard-to-find AM / PM and muted phones were the main problems. r11 fixes the day, adds a sound check and a name filter, and warns the new owner when a team is handed over. Details: [`User testing/Final round of user testing/`](User%20testing/Final%20round%20of%20user%20testing).
- **Class goals:** 108 of 100 people reached, and 6 people in one live session on 11-26 (goal: 5+). Details: [`numbers.md`](numbers.md).
- **The earlier prototype** (sicilyrose4.github.io/team-alarm-tasks) counted anonymous usage: 59 unique users by 12-02, most of them from teammates' Instagram posts on 11-29 and 11-30. Full numbers: [`analytics/latest.md`](analytics/latest.md).
- **Now:** preparing the final presentation (the deck, an intro video of the ringing dial, and a before and after loop of the new success screen). Open tasks are in [`todo.md`](todo.md).

## How we got here

| Date | What happened | Who |
|---|---|---|
| 11-02 – 11-03 | Set up the repo, team pages, interview template, and numbers tracker | Sicily, Saj |
| 11-03 – 11-09 | Each of us used 3 multiplayer apps and wrote down what made other people feel present ([`3 multiplayer notes/`](3%20multiplayer%20notes)) | Everyone |
| 11-04 | 7 interviews with college students about their days, their groups, and what gets in the way of connecting ([`notes/`](notes)) | Sicily (3), Quin (2), Saj (2) |
| 11-08 – 11-09 | Round 1 testing: a Figma question-and-answer app, and the first team alarm prototype ([`User testing/Round 1/`](User%20testing/Round%201)) | Quin, Sicily |
| 11-09 | *Who's the Bot?*, a live phone party game we explored as a multiplayer prototype ([live](https://whos-the-bot.vercel.app)) | Nathan |
| 11-10 | *Track clock*: a 3D running-track view of who woke up when ([`track-clock/`](Clique%20Clock%20drafts/track-clock)) | Nathan |
| 11-11 | Multiplayer team alarm prototype goes live with a QR code ([`Alarm Prototype for 11-11/`](Clique%20Clock%20drafts/Alarm%20Prototype%20for%2011-11)); crit notes; risks and guardrails | Sicily, Nathan |
| 11-12 | Settled on our focus: a shared alarm for team athletes and coaches | Team |
| 11-16 | Round 2 testing of the alarm ([`User testing/Round 2/`](User%20testing/Round%202)) | Quin, Sicily |
| 11-17 | *Clique Clock* iPhone app (SwiftUI, TestFlight build 5) ([`clique-clock/`](Clique%20Clock%20drafts/clique-clock)) | Nathan |
| 11-17 – 11-23 | Quin's UI variations: a web *Clique Clock* (branch `quin/clique-clock-ui`) and a restyled copy of the 11-11 prototype ([`quin-alarm/`](Clique%20Clock%20drafts/quin-alarm), branch `quin/alarm-prototype`) | Quin |
| 11-22 | Usage analytics: live dashboard, snapshot script, daily update ([`analytics/`](analytics)) | Sicily |
| 11-23 | Live prototype updates: close buttons on every pop-up, no Coach/Player labels, simpler start screen | Sicily |
| 11-24 | Public test: Instagram reel linking to the live prototype | Quin |
| 11-26 | Live multiplayer session in class: 6 people on their own phones at the same time | Sicily |
| 11-29 | Instagram posts with the app link | 3 teammates |
| 11-29 | Round 3 testing: live group test in 3 rounds ([`User testing/Round 3/`](User%20testing/Round%203)) | Saj |
| 12-02 | *Roll Call*: a game-style design of the team alarm with XP, streaks, and trophies ([`roll-call/`](Clique%20Clock%20drafts/roll-call)) | Saj |
| 12-02 | *Crew Clock* web prototype from the Figma flow ([`crew-clock-web/`](Clique%20Clock%20drafts/crew-clock-web)), then *Clique* V1, the live web app on a real server ([`clique-web/`](Clique%20Clock%20drafts/clique-web)) | Nathan |
| 12-02 | Group feedback round on Clique V1, then 3 rounds of design review pages (home, ringing, schedule, alarm editor, onboarding, logo, day overlay, time picker). Picks are in [`feedback-2026-12-02.md`](Clique%20Clock%20drafts/clique-web/feedback-2026-12-02.md) | Team, Nathan |
| 12-02 | *Clique* V2: every group pick built into the live web app (home pager, ringing and Everyone's up, schedule tab and day overlay, 3-step alarm editor, sound drawer with trim, owner and editor roles, invite links). Two A/B versions for user testing: [A](https://clique-clock.vercel.app/?v=a&x=1) and [B](https://clique-clock.vercel.app/?v=b&x=2). Server update in [`supabase/migrations/`](Clique%20Clock%20drafts/clique-web/supabase/migrations) | Nathan |
| 12-02 | *Clique Clock* iPhone app V2: rebuilt in SwiftUI to match the web app, same server, real alarms that ring through silent mode, push notifications ([`clique-clock/`](Clique%20Clock%20drafts/clique-clock)) | Nathan |
| 12-03 | Clique round 5 from Nathan's notes (web and iPhone build 7): quick edit panel, Alarm or Reminder with a "Rings for" people picker, TikTok-style sound trim, grain on gradients ([noise tuner](https://clique-clock.vercel.app/options/noise-tuner.html)), new top bar, peek at the next alarm, new app icon. Plan and reviews in [`clique-web/`](Clique%20Clock%20drafts/clique-web) | Nathan |
| 12-06 | Round 4 testing: two real groups used the live Clique web app. 6 changes found, each with 3 options built on the real app, then picks and a new alarm flow ([`User testing/Round 4/`](User%20testing/Round%204)) | Nathan, team |
| 12-06 | Round 4 picks built into the Clique web app: long curved time path with an AM / PM band, optional name, the day as the heading, 9 sound tiles plus Silent with a morphing backdrop, tap the dial to edit, wake times to the second ([`clique-web/`](Clique%20Clock%20drafts/clique-web), video [`sound-live.mp4`](User%20testing/Round%204/sound-live.mp4)) | Nathan |
| 12-07 | Nathan's notes on the round 4 build: 13 changes with before and after pictures, 3 short videos and a build plan ([`Crit notes/Nathan-NotesDec7/`](Crit%20notes/Nathan-NotesDec7/Nathan-NotesDec7.md)) | Nathan |
| 12-07 | Final round of user testing: 17 photos and 9 videos of groups using the Clique web app, with a summary of the feedback and what to change next ([`User testing/Final round of user testing/`](User%20testing/Final%20round%20of%20user%20testing)) | Quin, Nathan, Sicily |
| 12-07 | *Clique* r10 built from Nathan's notes and live on the web app: time dial that glides, AM / PM glow, 8 new sounds on swipeable pages, edit page with Alarm, Date and Location drawers (place suggestions), schedule cards in each sound's colours with hold and swipe to delete, list edits change only that day, Add Alarm page ([`snapshots/r10-2026-12-07-web/`](Clique%20Clock%20drafts/clique-web/snapshots/r10-2026-12-07-web)) | Nathan |
| 12-07 | *Clique* r11 live on the web app, from the final round of user testing: the day shows on the time screen ("Pick a day" chip), a one-time "Is your sound on?" check with a test sound, a stricter name filter for team, people, alarm and location names (crude and joke names, leetspeak, stretched letters, 69 / 420), and a heads-up for the new owner when the team is handed over. Migration 12. Snapshot `Clique Clock drafts/clique-web/snapshots/r11-2026-12-07-web/` |

## What we've learned

### From interviews (11-04)
We started with a broad brief about bringing people together, and talked to busy college students.
- **Time is the biggest barrier.** Packed, unpredictable schedules make group plans fall apart.
- **People are around others all day but rarely connect.** Real connection happens in small, familiar groups.
- **Accountability to someone else works better than willpower.** One person said the only screen-time limit that worked was one someone else controlled.
- **Shared routines and activities build closeness.** Teams, the gym, and recurring projects keep people coming back.
- **Groups depend on one planner,** and that's fragile when the planner is busy or leaves.

These led us to a team tool built on a shared daily routine (waking up for practice), where teammates hold each other accountable.

### From multiplayer notes
Multiplayer feels real when a design gives people an identity (avatars, names, colors), shows what they're doing right now (cursors, typing dots, moving snakes), and lets their actions affect yours. Small signals like hearts or "joined" messages make a space feel alive.

### Round 1 testing (11-08 – 11-09)
- **Figma Ask/Answer app (Quin, 5 testers):** everyone liked the simple look and colors, but navigation was the big problem. "Type here" sent people back to the home screen, and the answer page was cluttered.
- **First team alarm (Sicily, tested with family using a high school baseball team as the example):** people felt the pressure of not wanting to let teammates down ("if everyone else is awake and I'm not I feel left behind"). Testers split on whether snoozing should be allowed. The avatar circles took a moment to understand.

### Round 2 testing (11-16)
- **Navigation is much better.** Nobody got lost during setup.
- **Everyone liked the visuals:** the 3D clock, the dark look, and the movement.
- **The "flash" wake-up is the standout feature.** One tester said it solves a real problem: "sometimes people be on dnd."
- **The biggest gap is after the alarm is set.** 3 of 5 testers didn't know whether to tap something or wait.
- **Turning the alarm off needs visible feedback.** One tester thought it hadn't worked.
- **Showing the last person up in red feels like punishment,** even though they're awake.
- **Live multiplayer didn't work in the Apple developer build,** so we moved the test to the web prototype.
- *"I would hate this but it would work lol."*

### Round 4 testing (12-06)
- **Setting an alarm was the hard part.** AM / PM sat low on the screen, the name was required, and alarms saved for tomorrow without saying so. One group expected 24-hour time.
- **Sign-up's sample name looked filled in,** and the owner couldn't find Edit on home.
- **People tapped teammates to see exact wake times,** down to the second.
- **The everyone's-up screen was the favorite.** Picks and the new alarm flow are in [`board-flow.png`](User%20testing/Round%204/boards/board-flow.png).

### Round 3 testing (11-29)
- **Sync is the blocker.** Phones that fall back to the second sync server can't see the others, so players got "Couldn't find a team" for a correct code. Teams, cancellations, and approved excuses also vanish whenever the coach's page is closed.
- **The alarm only rings with the page open,** and closing the tab signs you out. Only the profile screen says so.
- **"Ringing" doesn't clear after you're up** (10 of 18 AI testers hit it), and results and rankings only appear after the 10-minute ring window.
- **The excuse flow was the standout,** and watching avatars flip to "Up" live is what testers liked most.

### Risks and guardrails (11-11)
Our core rule means one person can keep the whole team's alarm ringing, and most of our users are minors. [`team-alarm-risks.md`](team-alarm-risks.md) lists the risks (dead phones, griefing, shaming the last one up, privacy of wake times and rosters) and eight guardrails: a ring cap, an "out tomorrow" excuse, limits on coaches, safe joining, sensors that stay on the phone, minimal data, celebrating instead of shaming, and wake events the server can trust.

## Prototypes

The Clique Clock prototypes are in [`Clique Clock drafts/`](Clique%20Clock%20drafts). **🟢 Testing now** marks the one we're testing, and ✅ marks ones tested earlier.

| Prototype | What it is | Tested | Where |
|---|---|---|---|
| **Team Alarm (live web app)** | The multiplayer web alarm | **🟢 Testing now:** public Instagram test (11-24, 11-29), live class session (11-26), Round 3 (11-29) | https://sicilyrose4.github.io/team-alarm-tasks/ (code in the `sicilyrose4/team-alarm-tasks` repo). QR code: [`Alarm Prototype for 11-11/`](Clique%20Clock%20drafts/Alarm%20Prototype%20for%2011-11) |
| Clique Clock (iPhone) | SwiftUI app, V2 matches the Clique web app on the same server: real alarms (AlarmKit), push, widget | ✅ Round 2 (11-16) on V1; V2 headed to TestFlight (build 6) | [`clique-clock/`](Clique%20Clock%20drafts/clique-clock) |
| First team alarm | Sicily's first team alarm prototype | ✅ Round 1 (11-08 – 11-09) | [Claude artifact](https://claude.ai/artifact/AVyWuf59e2UNpBrXfcjGJt) |
| Quin's variations | Restyled versions in Quin's Figma UI | Not tested yet | [`quin-alarm/`](Clique%20Clock%20drafts/quin-alarm) and branch `quin/clique-clock-ui` |
| Roll Call | Saj's game-style design of the team alarm (XP, streaks, trophies) | Not tested yet | [`roll-call/`](Clique%20Clock%20drafts/roll-call) |
| Clique (web app) | The newest version (V2): many alarms per team, owner and editors set them, everyone slides to stop, live "who's up", schedule, sounds, style C design. Real server (Supabase). A and B versions for testing | Group feedback round and 3 design reviews (12-02); V2 ready to test | https://clique-clock.vercel.app and [`clique-web/`](Clique%20Clock%20drafts/clique-web) |
| Crew Clock (web) | The Figma "Crew Clock" flow as a phone web app on a local server, with a Lock Screen slide to stop | Used by the group 12-02 | [`crew-clock-web/`](Clique%20Clock%20drafts/crew-clock-web) |
| Track clock | 3D running track that winds into a coil, with teammates placed where they woke up | Not tested | [`track-clock/`](Clique%20Clock%20drafts/track-clock) |

Earlier explorations, before we settled on the alarm:

| Prototype | What it is | Tested | Where |
|---|---|---|---|
| Round 1 Figma app | Ask/Answer question app | ✅ Round 1 (11-08 – 11-09) | [Figma](https://www.figma.com/design/u8s8s1ItabKsIxPMgeFgjR/Bring-People-Together?node-id=1-4) |
| Who's the Bot? | Live party game exploring multiplayer | — | https://whos-the-bot.vercel.app |

## Team

- Nathan
- Sicily
- Quin
- Saj

## What's in this repo

- `README.md`: this file
- `log.md`: weekly work journal (what we tested, with whom, what happened, what surprised us) and the full timeline
- `todo.md`: shared to-do list with owners and due dates
- `numbers.md`: tally toward 100 people reached and 5+ people in one live session
- `3 multiplayer notes/`: each person's notes on 3 multiplayer apps
- `notes/`: one file per interview (`_template.md` to start a new one)
- `User testing/`: notes and takeaways from every round of prototype testing (`Round 1/` to `Round 4/`)
- `Crit notes/`: feedback from class critique
- `team-alarm-risks.md`: risks and guardrails
- `analytics/`: usage dashboard, snapshot script, and latest numbers
- `Clique Clock drafts/`: every Clique Clock prototype
  - `Alarm Prototype for 11-11/`: the live link and QR code
  - `clique-clock/`: the iPhone app code
  - `quin-alarm/`: Quin's restyled copy of the 11-11 prototype
  - `roll-call/`: Saj's Roll Call screen designs
  - `clique-web/`: the Clique web app, its server, the design review pages, and the group's picks
  - `crew-clock-web/`: the Crew Clock web prototype
  - `track-clock/`: the 3D track clock exploration
  - `stopwatch-3d/`: Blender scripts for the iPhone app's 3D stopwatch and onboarding
