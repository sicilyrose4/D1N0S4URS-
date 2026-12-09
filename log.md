# Log

A running work journal: what we did, when, and who did it.

| Date | What happened | Who |
|---|---|---|
| 11-02 – 11-03 | Set up the repo, team pages, interview template, and numbers tracker | Sicily, Saj |
| 11-03 – 11-09 | Each of us used 3 multiplayer apps and wrote down what made other people feel present ([`3 multiplayer notes/`](3%20multiplayer%20notes)) | Everyone |
| 11-04 | 7 interviews with college students about their days, their groups, and what gets in the way of connecting ([`interviews/`](interviews)) | Sicily (3), Quin (2), Saj (2) |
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
