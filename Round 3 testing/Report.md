# Clique Clock: live group test with 18 AI testers

**What ran:** 3 rounds of 6 testers on the live site (sicilyrose4.github.io/team-alarm-tasks). Each tester had its own recorded phone (390×844). In each round, one tester was the coach and five were players. They signed up, joined one shared team with the coach's code, got a real shared alarm, and reacted to it the way their persona would. They coordinated through a group chat, which is saved next to each round's videos.

- Each round used its own private test room (`?team=qa-r…`), so no real users saw the testers. The testing still shows up in the site's visitor stats, so those numbers include test traffic.
- Sign-up used fictional 555-01xx numbers. The site's test mode shows the code on screen and sends no texts.
- Testers ran on Claude Haiku (the cheapest model) and read the screen as text, not screenshots, to keep costs low.

| Round | Team | Testers | Length |
|---|---|---|---|
| 1 | Swim Team | Dana (coach), Marcus (snoozer), Priya (speedy), Leo (not techy), Kai (privacy skeptic), Ava (oversleeper) | ~25 min (stalled on bug #1) |
| 2 | Orgo Study Group | Jordan (organizer), Sofia (English as a second language), Theo (asks to be excused), Mia (power user), Ben (colorblind), Zoe (joins late) | ~8 min |
| 3 | Run Club | Rivera (captain), Sam (typos), Nia (screen reader), Eli (leaves and rejoins), Grace (one snooze), Omar (tries to break it) | ~8 min |

**Average ratings (1–5, 17 of 18 testers gave scores):**

| Rating | Average |
|---|---|
| Easy to start | 3.6 |
| Clear what's happening | 2.9 |
| Would use it | 3.6 |
| Would tell my group | 3.2 |

Rounds 2 and 3 scored higher than round 1, which hit bug #1.

---

## Bugs, most serious first

### 1. Phones on the two sync servers can't see each other (blocker)
The app connects to `broker.hivemq.com` and switches to `broker.emqx.io` if the first doesn't connect within 9 seconds. Nothing links the two servers, so a phone that switched is effectively in a different world.

**What happened:**
- In round 1, the coach and one player landed on the backup server and the other four on the main one.
- Four players got "Couldn't find a team with that code. Check it with your coach." for a code that was correct.
- The error blamed the user, so they kept retyping.

**How often:** it happened again in round 2 (1 of 6 phones) and was caught by the test setup, which kept reloading phones until they were on the main server.

**Fix ideas:** use one server; or publish to both servers and listen on both; or keep retrying the main server instead of switching.

### 2. "Ringing" never clears after you're up (10 of 18 testers hit it)
After "I'm up", and even after "Everyone's up", the home card still says "Ringing" or "Ringing now" and "Next 11:43 PM today", and the alarm details still say "Right now".
- Testers read this as the app not registering them.
- One tester (Marcus) found that "Back to home" put him back on the ring screen and he had to tap "I'm up" again.

**Likely cause:** the ring state lasts for the whole 10-minute ring window, whatever the person's status.

### 3. Two alarms close together: the older one wins
- In round 1, the coach made a second alarm 6 minutes after the first.
- Leo's and Ava's phones stayed on the old alarm's ring screen, so the new one never rang for them (visible in the round 1 side-by-side video).
- Ava's results then said "Didn't tap I'm up".

### 4. There's no results screen, and no ranking
- Coaches told players to "check results on the home screen", but home only shows the stale "Ringing" card.
- Priya (speedy) couldn't find where she ranked, which she called "the whole point".
- Only round 1 testers who reached the alarm's history saw times like "up in 0:16".

### 5. Snoozes aren't visible to the group, and 30 seconds is short
- Grace: her snooze showed up only on her own profile. The group result just said "Up", which she called "a sneaky loophole".
- A 30-second snooze didn't feel like a snooze to her ("expect 5 minutes or a choice").

### 6. Sign-in drops some joiners on the "New team" form
- Omar picked "Join a team", but after tapping the code notification he landed on "New team / Create team".
- Sam and Nia also had a stray sheet cover the screen right after sign-in.
- Typing 6 digits auto-verifies without saying it worked.

---

## Usability findings

- **Error messages blame the user, and some mistakes get no message at all.**
  - "Check it with your coach" (when the app was at fault).
  - An empty team code does nothing when you tap Join.
  - A 7-digit phone number just leaves "Send code" greyed out.
  - An empty name disables Continue with no reason given.
  - A wrong code shows "Looking for your team…" for a long time before failing.
- **"Coach" doesn't fit study groups or clubs.** The organizer of a study group felt odd being "Coach". Consider "Organizer", or let the team pick.
- **The alarm name and time can disagree.** "Library 8am grind" rang at 11:43 PM with no warning. The default (2 minutes from now) isn't labeled as a default.
- **Privacy wording** (Kai):
  - "Teammates who have your number can find you from their contacts" has no opt-out.
  - The activity feed shows everyone "You were up…" entries.
  - "Leave team" doesn't say whether your history stays visible.
- **Screen reader and accessibility** (Nia, Ben):
  - Some icon buttons have no names: the join sheet has an unlabeled close icon plus a separate "Close".
  - Avatars read as bare letters ("N G E S O"), and status words sit on a separate line from the name.
  - Good news: the ring screen legend spells statuses out in words (Up / Snoozing / Asleep / Excused), so it doesn't rely on color alone.
- **Cryptic numbers:**
  - "3/5 2m 02s 2" on results.
  - "Avg to get up 13s" after a single wake-up.
  - Single-letter day names ("S B M +1") were hard for Sofia, who speaks English as a second language.
- **"Leave team" is easy to hit by accident.** Zoe opened it by accident after scrolling. Eli found it buried below the activity feed.
- **Players still see "Create a team" and "Create alarm"** on home after joining, which confused some of them.
- **The team member count flickers** (6, then 5, then 6) as phones go on and offline.

## What worked
- Sign-up was fast. Almost everyone rated it 4.
- Late joiners (Zoe) got the existing alarm with a countdown, first try.
- **The excuse flow was the standout.** "Can't make it? Ask to be excused", then a note, then the coach approves within seconds. "Teammates only see Excused" made it feel low-stakes.
- Leaving and rejoining with the same code worked smoothly.
- The ring screen is calm and clear, with one big button, and double-tapping "I'm up" didn't double-count.
- Watching the team's avatars flip to "Up" in real time is what testers liked most, and it's the hook in nearly every quote.

## Testers' quotes
- "It rang, I hit I'm up, and it just worked, but I couldn't find out where I ranked, which is the whole point." (Priya)
- "I was late to my own alarm and it still let me in, and the group chat saw me get up, which is honestly the only reason I'd use it." (Zoe)
- "Right now my snooze is invisible to everyone, which is either a lucky break or a sneaky loophole." (Grace)
- "The app kept telling me to check with the coach like it was my fault." (Leo)

---

## Notes on the test itself
- **Problems caused by the test setup are left out of this report:**
  - The sign-in code banner disappearing too fast for the testers to read. On a real phone the text would stay in Messages, so I kept it on screen.
  - A banner that stuck around afterward, caused by that fix.
  - A "wrong saved time" report (07:49 vs 11:53). The recording shows the picker clearly said 11:53 PM; the tester's text view had caught off-screen wheel rows.
- **The testers can't hear the alarm sound or feel vibration,** and the "back" command is a keyboard Escape rather than a real swipe. Treat "back gesture does nothing" as unconfirmed.
- **The testers are AI personas, not real students.** Use this to find bugs and confusing spots before a real playtest, not as user research.

## Files in this folder
- **Round N - all phones (real time / 4x speed).mp4:** all 6 phones side by side on one clock.
- **Round N phones/:** each tester's own screen recording, plus the round's group chat.
- **Feedback/:** each tester's full written feedback.
