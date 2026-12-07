# Final round of user testing

Groups of students used the live Clique web app on their own phones. One person made a team, everyone else joined with a code, the "coach" set an alarm for about a minute out, and the group waited for it to ring together. We asked people to say out loud what they were doing.

- `photos/`: 17 photos from five sessions (a group of cadets in uniform, two tables of friends, an arts/design group that made a team called "KU Arts", and a studio group).
- `videos/`: 9 phone videos, about 10 minutes in all. The audio was transcribed with Whisper (large-v3-turbo) to pull the quotes below.

| Video | Length | What it shows |
|---|---|---|
| `0D0F3AA8…` | 2:33 | Full session: get started, join with a spoken code, set an alarm, it saves for tomorrow, then it rings |
| `AFB56DCD…` | 4:11 | Full session: coach sets up, alarm saves for tomorrow, can't find PM, the ring together |
| `E509EC09…` | 2:05 | Naming the team, joining, setting an alarm for 12:19 (mostly side conversation after that) |
| `B8774389…` | 0:17 | Making the "KU Arts" team and handing out the code |
| `9844A01B…` | 0:16 | The alarm rings; "slide to stop" |
| `43264B80…` | 0:12 | Stopping the alarm |
| `FFF0BFDA…` | 0:07 | The owner leaves and ownership moves to someone else |
| `466558DE…`, `CA8E80EC…` | 0:03, 0:02 | Reading out a joke team name |

## What people told us

**What worked**
- **Joining a team was easy.** Every group got everyone in with the code and nobody needed help.
- **Ringing together was the fun part.** "Oh, that's cool." "I'm gonna make you all wake up at the same time as me now." Slide to stop got a "Look at that."
- **The ring screen landed.** "Oh, that's kind of cool actually. That is cool."

**What went wrong**
1. **Alarms set for "a minute from now" saved for tomorrow.** This happened in at least two groups: "It says in one day and zero hours," "Oh, is it set for tomorrow?", "It says tomorrow… wait, how do I change it?" One tester gave up and made a second alarm.
2. **AM / PM was hard to find.** "How do I change the AM?… How do I make it PM? Scroll down." The group set alarms for the wrong half of the day first.
3. **The day picker was hidden.** "They couldn't find the calendar for a while." "There was no indication…"
4. **A phone on mute stayed silent.** "Oh, I have my phone on mute, so it doesn't work." The web app can't ring through silent mode.
5. **Codes were shared out loud and misheard.** Codes like "6YEPG6" and "QC8721" were read across the table and repeated. One person said "it's not giving me a code" before finding it.
6. **The wait felt long.** "That's a good long minute." "This is like the most awkward." Nothing on the screen fills the gap between setting the alarm and the ring.
7. **Handing off ownership surprised people.** When the owner left, the next person became owner with no warning: "Whoa… So now you're the owner. Oh, why, okay."

## What I see in the recordings (not said out loud)

- **The same timing bugs as Round 4.** The "saved for tomorrow" and "can't find PM" problems both came up in [Round 4](../Round%204/README.md) too. These sessions show the problem is real and repeatable, not one person's mistake.
- **Team names aren't filtered.** Two groups typed joke or crude team names on purpose ("you can try inappropriate words… it might error"). Nothing stopped them. For an app aimed at high school teams and coaches, names need a filter or a coach's approval.
- **Codes aren't easy to say out loud.** Letters and numbers like 6, Y, Q and C get misheard across a table. A QR code or a share link would be faster. One tester pulled up a QR code generator on their own to share the link (`IMG_2448.JPG`).
- **People test in groups, at a table, all at once.** Every session was friends at one table with the phones laid flat. The social moment (everyone's phone going off together) is what they reacted to most, so it's worth protecting in the next build.
- **The waiting time loses people.** In the longer videos, the talk drifts off topic while the minute passes. A countdown or a "who's ready" list during the wait would keep them in the app.
- **Silent mode matters most.** The core promise is "the alarm keeps ringing until everyone is up." If a muted phone doesn't ring, that promise breaks. The iPhone app (which rings through silent mode) is the answer here, and the web app should at least warn people to turn their sound on.

## What to change next, in order

1. Default a new alarm to today when the time hasn't passed yet, and show "Rings in 1 min" before saving.
2. Put AM / PM right next to the time, always visible.
3. Show the day on the time screen instead of a separate calendar.
4. Add a sound check ("Is your ringer on?") before the first alarm in the web app.
5. Add a QR code and a share link next to the team code, and drop letters that are easy to mishear (0/O, 1/I, 6/G).
6. Filter team names, or let a coach approve them.
7. Ask before handing off ownership when the owner leaves.
8. Show a countdown and who's ready while waiting for the ring.
