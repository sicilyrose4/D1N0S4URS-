# Round 4: live web app with real groups (Dec 6)

Two groups used the live web app (clique-clock.vercel.app) on their own phones in the browser, from a link. One person made a team, the rest joined with a code, they set a short alarm and woke up together. We recorded audio and two short videos, then transcribed the audio with Whisper (large-v3-turbo). Recordings stay off the repo to protect testers' privacy.

## What worked
- Joining with a code was "pretty self-explanatory". Nobody got stuck.
- Everyone liked the everyone's-up success screen.
- Watching the ring together kept the group engaged.

## What needed to change
1. **AM / PM was hard to find** on some phone widths, so alarms got saved for the wrong half of the day. One group expected 24-hour time.
2. **Nobody wanted to name the alarm.** They just wanted to set a time.
3. **Alarms were saved for the wrong day.** An alarm set for "1 minute from now" saved for tomorrow. The day was on step 2, and the calendar needed a scroll nobody noticed.
4. **The sign-up name field looked already filled in** (gray sample name, no box).
5. **The owner couldn't find Edit** on the home screen.
6. **People tapped a teammate** expecting their exact wake-up time, down to the second.

Smaller notes: one tester asked for a short preview before starting. Nobody used custom sounds.

## Options and picks
Each change got 3 options, built on the real app with sample data (`boards/`). Single phone screens are in `screens/`, and sketches from review are in `sketches/`.

| Change | Board | Pick |
|---|---|---|
| Sign-up name | `board-su.png` | Option 2, ready to type, without the hint line (`screens/name.su.4.png`) |
| Edit on home | `board-ed.png` | Option 3, tap the clock to edit |
| Exact wake time | `board-pr.png` | Option 1, seconds in the list |
| Time screen | `board-time.png`, then `board-t.png` | No title; numbers on a long curved path; one blended green-to-blue band with grain; pill AM / PM |
| Day | `board-day.png`, then `board-d.png` | The heading is the day, with a dot on today |
| Name and details | `board-name.png`, then `board-n.png` | Name moves to step 3 (optional). Name, Location and Rings for share one box; sound is a grid of 9 gradient tiles (see Final sound picker) |

The flow from these picks is in `boards/board-flow.png`. Picks are summed up in `boards/board-picks.png`.

## Final sound picker
`sound-final-v3.mp4` is the version to build: 9 sound tiles, each on its own grainy gradient. The pick shows at once (lit glass, a check that draws itself in). The background gradient behind the screen catches up over 2 seconds on a gentle ease-in-out, its color orbs handing off one after another. "Your own" is an outline that opens a sheet to record your voice or pick a song or video. Earlier rounds of this screen: `sound-tap.mp4`, `sound-window.mp4`, `sound-final.mp4`, `sound-final-v2.mp4` (those earlier videos play the animation faster than real).
