# Feedback: Ava, round 1 (updated after the join fix)

**Who I am**: Ava, 20, a swimmer who always oversleeps. A player who joins her coach's team with a code.

**What I did**
1. Tapped "Join a team", entered "Ava", tapped Continue, entered (785) 555-0106, tapped "Send code".
2. Read code 363815 from the MESSAGES notification and tapped Verify. Landed on "Join a team" asking for a team code.
3. Waited for Dana to post AV87, typed it, tapped Join. Got "Couldn't find a team with that code" five times over several minutes, along with Leo, Kai and Marcus. Posted in chat. Dana said the team existed.
4. After the coordinator's fix, retried AV87 and joined: "You joined Swim Team." Saw the 11:20 PM alarm, then Dana's new alarm (11:26 PM, "about 2 minutes from now").
5. Waited through the 11:26 PM alarm without tapping anything, with about six 45 to 60 second waits. My screen never showed a ring screen. It went from the alarm card to the home screen with "No alarms coming up" on its own.
6. Opened Swim Team, then the 11:26 PM alarm results, then my profile.

**What worked**
- Sign-up was short and clear. The sign-in code came as a notification and was easy to copy.
- After the fix, the join worked on the first try, and the team page listed me, Leo, Kai, Marcus and Priya.
- The results page is useful: a ranked "Got up" list with times ("1 K Kai 11:26 PM, up in 16s"), plus average wake time and snoozes for the whole alarm.
- The profile's "Alarm sound" choices (Pulse, Chime, Siren, Vibrate) with "Tap a sound to hear it" is a nice touch.

**Confusing or broken**
- **Join a team**, typing AV87 and tapping Join: "Couldn't find a team with that code. Check it with your coach." Happened for every player until the coordinator's fix (the coach's phone was on a different sync server). Severity: **blocker**, fixed in test.
- **Join a team**, while looking up: "Looking for your team..." with a disabled Join button. Took a while. Severity: minor.
- **Ring never reached me**: I waited through the 11:26 PM alarm, and my screen never showed a ring. Instead it went to the home screen with "No alarms coming up." Kai and Priya got up on the results page, so the alarm did ring for them. Severity: **blocker** for the ring experience. Not confirmed whether it needs the profile page open or the volume up. The profile says "Keep this page open with the volume up so the alarm can ring," which I wasn't doing, so that may be the reason.
- **Home screen after the alarm**: "Next alarm / No alarms coming up / Create one and everyone on the team gets it." Right after the 11:26 PM alarm, this reads like the alarm vanished with no record of what happened. Severity: annoying.
- **Alarm results for me**: my row reads "Ava (you) – A Didn't tap I'm up," and Leo's reads the same. The label "Didn't tap" is shaming. It doesn't say I'm asleep or give a next step. Severity: annoying (for an oversleeper, this is the main thing I'd see).
- **Results header**: "3/5 2m 02s 2 / Got up, Avg to get up, Snoozes" is cryptic. It's not clear that 3/5 means three of five got up. Severity: minor.
- **Profile**: "Your mornings: 0 – 0 / Wake-ups, Avg to get up, Snoozes." Zeros with no context feel empty rather than encouraging, and nothing explains how to get a wake-up. Severity: minor.
- **Back navigation**: the system "back" command did nothing on the results page. I had to scroll up to find "Back" and tap it. Severity: minor.
- **Alarm time wording**: the first alarm said "11:20 PM" in chat, but the brief said about 2 minutes from now, and the new alarm came 6 minutes later than it said. Severity: minor.

**Ratings (1-5)**
- Easy to start: 3. Sign-up was smooth. The join failure cost a lot of time.
- Clear what's happening: 2. The ring never showed, and "Didn't tap" needs context.
- Would I actually use it: 3. The team list and results are fun, but I couldn't see the alarm ring.
- Would I tell my group about it: 2. Fine once it works, but the "Didn't tap" label would make me feel called out in front of my team.

**Motivating or shaming?** Mostly shaming. The results list says "Didn't tap" next to my name, visible to the whole team, with no line about being asleep or trying again. Kai, Priya and Marcus (who got up in a few minutes) are shown as wins. The lack of a ring screen for me made it feel like I was locked out, not woken up.

**One change I'd make first**
Make sure the ring actually shows on every player's phone, even from the home screen. Then change "Didn't tap" to a neutral line like "Still asleep" or "Hasn't checked in," with a "Tap to get up" nudge.

**Quote**
"Joining was painful and then the alarm just never showed up for me, and then the team saw I didn't tap."

**Top issue**: The alarm never rang on my phone, and the results label "Didn't tap" makes missing it feel shaming.
