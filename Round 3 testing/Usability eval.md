# Clique Clock Usability Eval (revised)

Nov 30, 2026 · Saj

## Evaluation basis

The biggest risks are not in onboarding. They come from how the prototype runs: alarms only ring while the page is open, closing the tab erases the account, and teams exist only while the coach's page is open.

- **Source:** `index.html` from [`sicilyrose4/team-alarm-tasks`](https://github.com/sicilyrose4/team-alarm-tasks) (identical to the live site on Nov 30). `preview.html` and `stats.html` were not reviewed.
- **Purpose:** find usability strengths, friction points, confusing interactions, and opportunities for improvement.
- **Method:** 18 simulated personas across three rounds. Each step and observation was checked against the code; where the app already solves a problem, the entry says so.
- **Companion test:** the live group test with 18 AI testers is in [`Report.md`](Report.md).

Key prototype facts that shape every round:

| Behavior | Value in code |
| --- | --- |
| Where the alarm rings | Only in an open browser tab with sound on; no push notifications |
| Account storage | Current tab only; closing the tab signs you out |
| Sync | Public MQTT servers (HiveMQ, EMQX); a peer counts as offline after 35 s |
| Team availability | A team exists only while its coach's page is open |
| Ring window | 10 min, then "Didn't tap I'm up" |
| Snooze | 30 s each, 2 per alarm |
| Verification code | Any 6 digits pass; the code is never checked |
| Sample data | Fake teammates (Maya, Jordan, Theo and others) appear as contacts, then join and wake on their own |

## Round 1: First impressions and onboarding

Goal: see whether a first-time user understands the product, gets through sign-up, and reaches a team.

### 17-year-old high school athlete

Comfortable with social media, new to productivity apps. **Task:** join a team and understand the shared alarm.

1. Opens the app and taps **Join a team**.
2. Enters a name ("Your teammates see this.").
3. Enters a phone number. The screen says "We'll text you a code," with small print below: "Test version: no text is actually sent."
4. A fake Messages banner shows a code; tapping it fills the code in.
5. The team-code sheet opens automatically; enters the code.
6. Opens the team and its alarms.

- The role screen is clear, and "Join a team" is an easy start.
- The test-version note exists, but the main text and the next screen ("Sent to +1…") say a text was sent.
- If the coach's page is closed, the code fails after 12 s with "Couldn't find a team with that code." The athlete will assume they mistyped it.

**Issue:** make the sign-up copy agree with the test note. When a code fails, say the coach's app may need to be open.

### 46-year-old parent setting up a team for their child's group

Limited experience with newer app interfaces. **Task:** create a team and invite players.

1. Taps **Create a team**, enters name and phone, verifies.
2. The New team sheet opens automatically: team name, color, and "Add from contacts."
3. Taps "Add from contacts" and sees a simulated permission alert ("Nothing is uploaded.").
4. Taps **Create team**; the app goes straight to the invite screen with a QR code, team code, "Share invite link," and "Add from contacts."

- No searching is needed; the invite screen appears on its own.
- The sheet already says "You'll get a team code and QR to share once the team is made."
- The contact list mixes real users with sample people. Invited sample people "join" within seconds, so the parent may think real players joined.

**Issue:** say on the invite screen that players are on the team only after they accept or enter the code.

### 21-year-old college student

Expects familiar mobile patterns. **Task:** sign up, join a team, and find the next alarm.

1. Joins with a code and lands on the home screen.
2. Reads the next-alarm card: team, time, countdown ("in 9h 12m"), day, repeat, and teammate faces.
3. Opens the alarm: "Next: Tomorrow · set by Coach."

- The next-alarm card is a strong starting point.
- Nothing on home or the alarm says it only rings if this page stays open. That line appears only on the profile screen.

**Issue (critical):** show "Keep this page open with the sound on" after joining, on the home screen, and on every alarm.

### 19-year-old athlete cautious about personal data

**Task:** join while understanding what teammates and others can see.

1. Reads "Your teammates see this" on the name screen.
2. Reaches the phone screen and questions why a number is needed.
3. Reads "your number stays on this phone."

- The phone claim is true: the number is never sent.
- Name, teams, alarms, wake-up times, and excuse reasons and notes are sent through public servers on a guessable channel.
- The excuse sheet says "Teammates only see 'Excused'," but every teammate's browser receives the full reason and note.

**Issue:** add a short, honest note on what is shared and with whom. Send excuse details only to the coach.

### 35-year-old recreational coach

Wants a fast setup. **Task:** create a team, invite players, set the first alarm.

1. Signs up; the New team sheet opens. Picks a name and color.
2. Creates the team and lands on the invite screen; shares the code.
3. Taps **Done**, then **Create alarm**.
4. Sets the time, Repeat, and "Ring my phone" (default: "No, just watch"); taps **Create alarm**.
5. Sees "Alarm set for everyone on [team]."

- The order is clear. Before a team exists, home says "Make a team, invite players, then set alarms."
- The alarm screen tells the coach "Your phone won't ring for this one."
- If the coach closes the page, the team disappears for players who have not joined yet.

**Issue:** tell coaches their phone hosts the team and must stay open while players join.

### 18-year-old athlete who skips onboarding text

**Task:** reach a team alarm as fast as possible.

1. Picks a role, enters a name and a 10-digit number.
2. Taps the code banner; the code fills and submits itself.
3. The team-code sheet opens.

- Four screens come before the team code, but auto-fill makes verification quick.
- The code banner disappears after about 5 s. A user who misses it does not know that any 6 digits work.

**Issue:** for testing, skip the phone steps or keep the code visible on the verify screen.

## Round 2: Everyday usage and core functionality

Goal: see how people use the app once accounts and teams exist.

### 20-year-old student balancing classes, practice, and work

**Task:** set a recurring alarm for weekday morning practice.

1. Taps **Create alarm**. The wheel starts at the current time plus 2 minutes.
2. Scrolls hours (1–12) and minutes (00–59), then taps AM or PM.
3. Opens **Repeat** and picks **Weekdays** (other presets: Once, Every day, or pick days).
4. Names the alarm (optional; defaults to "Alarm") and taps **Create alarm**.

- The Repeat presets make recurring schedules easy.
- Scrolling to an exact minute on a 60-item wheel takes care.
- A user who skips the wheel creates an alarm that rings for the whole team in 2 minutes.

**Issue:** offer typed time entry, and start the wheel at a typical time such as 7:00 AM.

### 18-year-old athlete who forgets schedules

**Task:** find when the next team alarm rings.

1. Reads the next-alarm card on home: time, countdown, day, repeat.
2. Opens the alarm: "Next: Tomorrow · set by Coach" and the "Who's in" list.

- Alarms have no on/off switch, so the countdown already shows the alarm is active.
- What is missing is whether *this phone* will ring: the page must be open and sound must have been turned on by a tap.

**Issue:** add a "ready to ring" indicator: page open, sound on, connected.

### 22-year-old athlete new to shared alarms

**Task:** understand what happens when a team alarm rings.

1. Before the alarm, "Who's in" shows names with no status.
2. When it rings, a full-screen view shows the time, a grid of teammate initials colored by status, and a legend: Up, Snoozing, Asleep, Excused.
3. Taps **I'm up** and sees "You're up · 3 teammates not up yet," then "Everyone's up."

- The legend explains the colors at the moment they matter.
- The grid shows initials only; names appear only after the user taps I'm up.
- Nothing before the first alarm says teammates will watch each other's status live.

**Issue:** explain the shared status once, before the first alarm.

### 19-year-old athlete who snoozes often

**Task:** snooze, then mark themselves awake.

1. Taps **Snooze · 2 left**.
2. Sees "Rings again in 0:30."
3. When it rings again, taps **I'm up now**.

- Each snooze lasts **30 seconds**, and only 2 are allowed. Phone alarms usually snooze for 5–10 minutes.
- Teammates see the user turn purple ("Snoozing"), and the results list shows "Snoozed 1x."
- After 10 minutes the alarm stops and the user is listed as "Didn't tap I'm up."

**Issue:** if 30 s is a demo shortcut, say so. Tell users that snoozes are visible to the team.

### 39-year-old coach managing several players

**Task:** check who is awake and review team activity.

1. Home shows "Ringing now" with counts for Up, Snoozing, Asleep, Excused.
2. Opens the alarm for the live list, then the team page for roster and Activity.

- The live card is a fast entry point.
- With several teams ringing at once, home shows only the first.
- Activity shows the 8 latest items. The coach's own actions appear only on the coach's device.
- Players who joined by code drop off the roster when their page closes.

**Issue:** keep offline players on the roster, and give coaches an overview of all teams.

### 23-year-old athlete on two teams

**Task:** create an alarm for one team without assigning it to the other.

1. Taps **Create alarm** on home.
2. Checks the team chip at the top right and changes it from the dropdown.
3. Sets time and repeat, then saves. The toast confirms "Alarm set for everyone on [team]."

- From home, the team always defaults to the first team in the list, not the last one viewed.
- From a team page, "Add an alarm" preselects that team.
- Players can create alarms too, and those alarms ring for every teammate.

**Issue:** default to the last team viewed, or ask which team before the time. Decide whether players should set team-wide alarms.

## Round 3: Edge cases, errors, and trust

Goal: find less common situations that could hurt trust, safety, or long-term use.

### 18-year-old athlete who is usually last up

**Task:** understand what happens when everyone else is already awake.

1. The ring screen shows most teammates' initials in the "Up" color; theirs is still "Asleep."
2. Taps **I'm up**.
3. Later, the alarm page shows "Last time": Got up 5/6, average time to get up, total snoozes, and a ranked list with each person's time ("up in 4m 12s").

- Visible status can drive accountability.
- The ranked list, "Didn't tap I'm up," and the team feed ("4 of 6 got up") can single people out.
- There is no setting to hide rankings or times.

**Issue:** avoid framing the last person as a failure. Consider making rankings and times optional.

### 20-year-old athlete recovering from an injury

**Task:** ask to be excused from an upcoming alarm.

1. Opens the alarm and taps **Can't make it? Ask to be excused**.
2. Picks **Injured** (others: Sick, Family, Other), adds an optional note, taps **Send to coach**.
3. Sees "Excuse sent · Tomorrow · Injured · waiting for coach."
4. Gets a banner when the coach decides.

- The pending status is already shown.
- A request covers only the next occurrence. A week-long injury needs a new request each day, and the next one can't be sent until the current one passes.
- If the coach never answers, the alarm still rings for the player. A request can't be withdrawn.

**Issue:** allow a date range, and tell the player what happens without a reply.

### 42-year-old coach reviewing requests

**Task:** approve or deny an excuse request.

1. Gets a banner: "Theo wants to be excused."
2. Home shows "Requests · 1" with the player, alarm, day, reason, and note.
3. Taps **Approve** or **Deny**; the card disappears and a toast confirms.

- Approve and Deny are clear, and the reason and note are visible.
- A decision can't be changed, and decided requests leave no list behind; only the coach's own Activity feed records them.
- The coach only sees a request while the player's page is open.
- An approved excuse reverts to "pending" whenever the coach's page is closed, so the alarm rings for the player anyway.

**Issue (critical):** keep decisions after the coach goes offline. Add a request history the coach can change.

### 19-year-old athlete who set an alarm for the wrong day

**Task:** fix an alarm they created without making a duplicate.

1. Opens the alarm and taps **Edit** (shown only to the coach or the alarm's creator).
2. The "Edit alarm" screen reuses the create screen; changes the repeat days.
3. Taps **Save changes** and sees "Alarm updated."

- The alarm is updated in place; no duplicate is made.
- Online teammates get a banner: "Alarm changed · [team]."
- The edit screen does not say the change reaches everyone.

**Issue:** add "Changes go to everyone on [team]" to the edit screen.

### 28-year-old coach whose practice is canceled

The original persona was an athlete, but only coaches can cancel. **Task:** cancel tomorrow's alarm for everyone.

1. Opens the alarm and taps **Cancel Tomorrow for everyone**.
2. The button becomes "Canceled Tomorrow · Undo"; the toast says "Canceled. The team sees it."
3. Players see "Coach canceled Tomorrow. It won't ring for anyone." and a banner.

- Canceling a day and deleting the alarm are already separate. Delete is its own link with a confirmation ("It goes away for everyone on the team.").
- Only the next occurrence can be canceled, not a later date.
- The cancellation holds only while the coach's page is open. If it is closed, the alarm rings for players anyway.

**Issue (critical):** keep cancellations after the coach goes offline, and allow canceling any date.

### 18-year-old athlete with an older phone and weak internet

**Task:** join a team and tell whether alarm information is current.

1. Enters a code; the button reads "Looking for your team..." for up to 12 s.
2. Opens the team and its alarms.
3. Loses connection.

- The app tries a second server after 9 s.
- Teams and alarms seen earlier stay visible, but only until the tab closes.
- There is no connection indicator. During a ring, a teammate who is offline shows as "Asleep."

**Issue:** show connection status and "last updated," and show "offline" separately from "asleep."

## Consolidated findings

Two critical problems come from how the prototype runs, not from screen design. Fix them before live testing, or explain them to participants.

| Priority | Area | Why it matters |
| --- | --- | --- |
| Critical | Alarm reliability | The alarm rings only in an open tab with sound on, and closing the tab erases the account. Nothing outside the profile screen says so. |
| Critical | Coach-dependent state | Teams, cancellations, and approved excuses disappear whenever the coach's page is closed. Canceled alarms and excused players then ring anyway. |
| High | Privacy | Data goes through public servers. Excuse reasons and notes reach every teammate's browser, despite "Teammates only see 'Excused'." |
| High | Shared status | Users aren't told before the first alarm that status is live and visible. Snoozes are public and last only 30 s. |
| High | Social pressure | Rankings, wake-up times, and "Didn't tap I'm up" can't be hidden. |
| Medium | Onboarding copy | "We'll text you a code" contradicts the test-version note, and any 6 digits pass. |
| Medium | Alarm creation | The wheel defaults to 2 minutes from now, home defaults to the first team, and players can set alarms that ring for the whole team. |
| Medium | Excuse workflow | A request covers one occurrence; decisions can't be changed and leave no history. |
| Medium | Connection status | There is no online indicator, and offline teammates show as "Asleep." |
| Low | Coach overview | Home shows one ringing team at a time. |

## Strengths

1. A clear first choice between joining and creating a team.
2. Three ways to join: team code, QR code or invite link, and an invite from contacts that shows on the home screen.
3. Guided setup: a coach goes from sign-up to the New team sheet to the invite screen with no searching.
4. Repeat presets (Once, Weekdays, Every day) plus custom days.
5. A next-alarm card with a live countdown, and a "Ringing now" card with status counts for coaches.
6. A ring screen with a status legend, snooze count, and an "Everyone's up" finish.
7. An excuse workflow with a visible pending state and banners when the coach decides.
8. Canceling one day is kept separate from deleting an alarm, and both state they affect everyone.
9. Clear confirmation toasts that name the team ("Alarm set for everyone on [team]").

## Next steps for live testing

1. Before each session, tell participants to keep the page open with sound on, and keep the coach's page open the whole time.
2. Tell participants that sample teammates (Maya, Jordan, Theo and others) are fake and wake on their own, and that Theo files a sample "Sick" excuse.
3. Test onboarding with real first-time users, noting where they hesitate on the phone and code screens.
4. Have users set an alarm with no instructions and check the time and team they end up with.
5. Ask participants to explain each status (Up, Snoozing, Asleep, Excused) and who can see it.
6. Ask how they feel about rankings and wake-up times being visible.
7. Test joining, canceling, and excuses on at least three physical phones, including closing the coach's page mid-session.
8. Test losing and regaining connection, and closing and reopening the tab.
9. Prioritize fixes by observed task failures, not by this simulation.

## Limitations

This is a code-informed simulation. No participant completed these tasks, and no issue here was observed in a live session. Every app behavior was checked against `index.html`, but timing on real phones, browsers, and networks was not tested. The next stage should use real participants on the live prototype, with consent-based screen recordings and task notes, compared against these findings.
