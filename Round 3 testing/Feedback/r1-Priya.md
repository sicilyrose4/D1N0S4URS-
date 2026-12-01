# Feedback: Priya, round 1

**Who I am**: Priya, 20, pre-med swimmer. Efficient, impatient with clunky apps, and I want to be up and out the door.

**What I did**
1. Signed up as "Join a team" with name Priya and phone (785) 555-0103.
2. Tapped the MESSAGES sign-in notification (code 485146). It landed me on the "Join a team" sheet, not on a verify step.
3. Waited for the coach. Read AV87 from the group chat, typed it, and tapped Join. I joined Swim Team.
4. Waited for the 11:20 PM Morning lift alarm. It rang, and I tapped "I'm up" right away.
5. Closed the sheet and tapped into Swim Team to look for ranking. The team page shows the roster and an activity feed, but no rank.
6. Waited through the coach's "wrapping up" and a new 11:26 PM alarm. Retried AV87 per the coordinator note and got the join to succeed. Tapped "I'm up" again.

**What worked**
- The join flow is short: two fields, then Join. The team code in chat is easy to find.
- "I'm up" is one big tap on the ring screen, and it confirms immediately.
- The home card shows the next alarm, team name, member count and coach at a glance.
- The second alarm's screen lists who is up and who is not ("3 teammates not up yet", with initials), which is useful.
- The team roster and activity feed ("You were up for Morning lift") are clear.

**Confusing or broken**
- Sign-in: tapping the MESSAGES code notification skipped the verify step and dropped me straight into "Join a team". I never typed the code. Minor, but it felt like a skipped step. Annoying if the notification is missed.
- Join failure: AV87 returned "Couldn't find a team with that code" for Leo, Kai, Marcus and Ava, and the coach was not sure it existed. It worked for me on the first try. The coordinator says it was a sync-server problem on the coach's side. Blocker for them, not reproducible for me. Worth a clearer error message (for example "Team not found, check with your coach") and a retry.
- Ring screen after the first alarm: the header says "Everyone's up" with "1 up" while I was the only one up. The wording contradicts the count. Annoying.
- Home card kept saying "Swim Team Ringing" after I tapped "I'm up". Minor, but it looks stale.
- Alarm detail (tap Morning lift): shows "Ringing" and a "Right now · 1" list with only me. It doesn't show ranking or teammates' status. Annoying.
- No ranking anywhere I could find. The brief asked me to check where I ranked, and I couldn't see any rank. Annoying to blocker, depending on whether ranking is meant to exist.
- Back gesture: `back` on the alarm detail did not leave the screen. Annoying.
- Taps: join took 3 taps (Join a team, type code, Join). The alarm took 1 tap. Reaching the group status took 3 taps. That's fine.

**Ratings (1-5)**
- Easy to start: 4. Sign-up and join are short. The lost verify step and the code error take a point off.
- Clear what's happening: 3. The ring screen and roster are clear, but the "Everyone's up / 1 up" wording and the stale "Ringing" label are confusing.
- Would I actually use it: 4. The one-tap "I'm up" and a shared alarm are exactly what a team needs. Only if it reliably joins.
- Would I tell my group about it: 3. I'd tell them, but only after the join error is fixed and I can see my rank.

**One change I'd make first**
Make the join error recoverable and self-explaining. Show a clear "team not found" message with a retry, and confirm the team exists before the coach posts the code.

**Quote**
"It rang, I hit I'm up, and it just worked, but I couldn't find out where I ranked, which is the whole point."

Top issue: the team code failed for four of five teammates, and the screen gave no useful guidance.
