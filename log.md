# Log

A running work journal, updated at least once a week: what we tested, with whom, what happened, and what surprised us. Newest week first. The full day-by-day timeline is at the bottom.

## Week of 2026-12-08

**What we tested:** Nothing new. This week is the final presentation.

**With whom:** -

**What happened:** Built the final deck (17 slides) in Figma using the app's own styles: grain gradients, glass boxes, and lime and gold tags. Made a motion intro of the ringing dial (the beeps speed up, friends land on the ring, *Everyone's up*) that ends on our cover, and a before and after loop for the "3 of 5 testers didn't know what happens next" slide. Moved the interview files to `notes/` and started `todo.md`.

**What surprised us:** -

**What we're changing because of it:** -

## Week of 2026-12-01

**What we tested:** Clique V1 in a group feedback round (12-02). Round 4 (12-06): the live Clique web app with real groups. The final round of user testing (12-07).

**With whom:** Our group for the 12-02 review. Two groups of students on 12-06. 18 students in 6 groups on 12-07 (a group of cadets, two tables of friends, an arts and design group, and a studio group), all on their own phones.

**What happened:** Joining a team with a code was easy for every group, and ringing together was the fun part ("Oh, that's cool"). The same problems showed up on 12-06 and 12-07: alarms set for "a minute from now" saved for tomorrow, AM / PM was hard to find, and the day picker was hidden. A phone on mute stayed silent, codes read across the table got misheard, the wait before the ring felt long, and the next owner got no warning when the owner left.

**What surprised us:** The *Everyone's up* screen was the favorite in both rounds. People tapped teammates to see their exact wake time, down to the second. Two groups typed joke or crude team names on purpose, and nothing stopped them.

**What we're changing because of it:** r10 and r11 (12-07): the day shows on the time screen, a one-time "Is your sound on?" check, a name filter for teams, people, alarms and locations, and a heads-up for the new owner. Still open: a QR code or share link next to the team code, and a countdown while waiting for the ring (see `todo.md`).

## Week of 2026-11-24

**What we tested:** A public test from an Instagram reel (11-24) and teammates' Instagram posts (11-29). A live multiplayer session in class (11-26). Round 3 (11-29): a live group test on the site in 3 rounds.

**With whom:** 6 people on their own phones at the same time in class. About 49 visitors from the Instagram posts. 18 AI testers with different personas (coach, snoozer, screen reader user, someone trying to break it), 6 per round.

**What happened:** The counter reached 59 unique users by 12-02. In Round 3, sync was the blocker: phones on the second sync server couldn't see the others and got "Couldn't find a team" for a correct code. The alarm only rang with the page open, and "Ringing" didn't clear after you were up (10 of 18 testers hit it). "Clear what's happening" scored 2.9 out of 5.

**What surprised us:** Most of the growth came from teammates' posts (28 users on 11-29 and 27 on 11-30), not the reel. Testers liked the excuse flow most, and watching avatars flip to "Up" live.

**What we're changing because of it:** We built Clique V1 (12-02), a new web app on a real server.

## Week of 2026-11-17

**What we tested:** No formal test. We started measuring real use with the analytics counter (11-22).

**With whom:** 11 people who opened the shared link from 11-23 to 11-27.

**What happened:** Built the Clique Clock iPhone app (TestFlight build 5), Quin's UI variations, and the usage dashboard. Updated the live prototype: close buttons on every pop-up, no Coach / Player labels, and a simpler start screen.

**What surprised us:** -

**What we're changing because of it:** -

## Week of 2026-11-10

**What we tested:** The team alarm v1 (11-10), the live prototype with a QR code at crit (11-11), and Round 2 of the alarm (11-16).

**With whom:** 4 classmates on their own phones (11-10), the class at crit (11-11), and 5 testers in Round 2.

**What happened:** In Round 2 navigation was much better and nobody got lost during setup. The "flash" wake-up was the standout ("sometimes people be on dnd"). The biggest gap came after the alarm was set: 3 of 5 testers didn't know whether to tap something or wait, and one thought turning the alarm off hadn't worked.

**What surprised us:** Showing the last person up in red felt like punishment, even though they were awake. Live multiplayer didn't work in the Apple developer build. *"I would hate this but it would work lol."*

**What we're changing because of it:** We settled on our focus (11-12): a shared alarm for team athletes and coaches, with the risks and guardrails in `team-alarm-risks.md`. We moved live tests to the web prototype.

## Week of 2026-11-03

**What we tested:** 7 interviews (11-04), each of us tried 3 multiplayer apps, and Round 1 (11-08 to 11-09): a Figma question-and-answer app and the first team alarm prototype.

**With whom:** 7 college students in the interviews. 5 testers for the Figma app (Quin). Family members for the alarm, using a high school baseball team as the example (Sicily).

**What happened:** Time was the biggest barrier to connecting. Real connection happens in small, familiar groups, and groups depend on one planner. In Round 1, people liked the Figma app's look but got lost in its navigation. With the alarm, people felt the pressure of not letting teammates down ("if everyone else is awake and I'm not I feel left behind").

**What surprised us:** Accountability to someone else worked better than willpower: the only screen-time limit that worked for one person was one someone else controlled. Testers split on whether snoozing should be allowed.

**What we're changing because of it:** We moved from a broad brief to a team tool built on a shared daily routine: waking up for practice.

## Timeline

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
| 12-08 | Final presentation: 17 slides in Figma, restyled with the app's grain gradients, glass boxes and lime / gold tags, with a live demo slide and a QR code to the app | Saj |
| 12-08 | Presentation intro: a motion graphic of the ringing dial (the beeps speed up, friends land on the ring, *Everyone's up*) that ends on our cover, as an MP4 with the app's ring sound | Saj |
| 12-09 | Before and after loop for the "3 of 5 testers didn't know what happens next" slide: the old alarm just stops, the new one ends on the lime *Everyone's up* screen | Saj |
