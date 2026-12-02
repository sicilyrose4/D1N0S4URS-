# Round 3 feedback: Omar

**Who I am**: Omar, 23, CS student who likes to poke at apps until they break, and a player on the Run Club team.

**What I did**
- Opened the app, tapped "Join a team", and tapped Continue with an empty name (button is disabled, no hint why).
- Typed a name with emoji and 24+ characters; the field silently cut it to "Omar 🔥🔥 Qaisi Ibrahim " with no message.
- Pressed `back` on the name screen (nothing happened), then tapped the on-screen Back button (worked, returned to role picker, name field cleared).
- Entered "Omar", phone 7855550126, sent the code, then tapped Verify with an empty code and tapped "Send a new code" (it kept stacking "New code sent" text).
- Tapping the MESSAGES code notification signed me in, but I landed on a "New team" / "Create team" form instead of the home screen. Tapping Close fixed it.
- Joined the team with an empty code (Join does nothing), a bad code "ZZ" (spinner "Looking for your team..." then stuck), then the real code D8U7 (first showed a stale error, then joined "Run Club").
- Posted "joined" in chat, watched the coach create "Sunrise 5K", waited for the ring, tapped "I'm up" twice quickly.

**What worked**
- Join with the real code works and the team appears on home with "You joined Run Club".
- The phone field formats to (785) 555-0126 as you type.
- Back button on the sign-in screens works; the code screen clearly says where the code was sent.
- The ring screen is clear: big time, who's up, "Back to home" to finish.
- Group chat shows coach messages and join/back-in updates in real time.

**Confusing or broken**
- Sign-up name screen: Continue is disabled with an empty name and nothing says why. Minor.
- Name over 24 characters or with emoji is cut off silently, no counter or error. Minor.
- `back` gesture does nothing on the "What's your name?" screen (only the on-screen Back works). Minor.
- After the MESSAGES code tap, I was signed in but shown "New team / Create team" (with a leftover "New code sent" line) even though I picked "Join a team". Looks like the wrong flow. Annoying, possibly blocker for a player who taps the code.
- "Send a new code" stacks "New code sent" and the old notification stays on screen. Minor.
- Join with an empty code: tapping Join does nothing, no message. Annoying.
- Join with a bad code: button shows "Looking for your team..." and stays disabled for many seconds, then "Couldn't find a team with that code. Check it with your coach." The error text stays after I fixed the code and it is unclear whether it refers to the old or new code. Annoying.
- Team member count flickers: home said "6 people", then "5 people" on the next screen; roster showed 5 while Eli was already in chat as "joined". Minor.
- Coach's chat said 7:49 PM, then a correction said the app saved 11:53 PM. Confusing for players who read the first message. Annoying.
- Alarm named "Sunrise 5K" shows "Once · Today PM" with the time split across lines ("11:53 / PM"). Minor layout.
- After I tapped "I'm up" and went Back to home, the home card still says "Ringing now" and "Next 11:53 PM today" even though I'm already up. Annoying.
- The "You're up" screen says "1 teammate not up yet" but the list shows Sam as the only one not up, with no explanation of what happens next. Minor.

**Ratings (1–5)**
- Easy to start: 3. Role choice is clear, but the sign-up has several silent dead ends (empty name, empty join code).
- Clear what's happening: 3. Good once you're in; the join error and the wrong "New team" screen are not clear.
- Would I actually use it: 4. Ringing and seeing who's up is a real hook for a group that oversleeps.
- Would I tell my group about it: 3. Would tell them after the sign-in bug is fixed; the coach's time correction in chat would worry people.

**One change I'd make first**
Route the user to the role they picked after sign-in (and show an error on Join when the code is empty), so the first screen after sign-in is never the "New team" form.

**Quote**
"It actually got everyone out of bed, and the ring screen is clean, but the first sign-in dumped me on the wrong screen and I had to hunt for Close."

Top issue: signing in via the code notification dropped a joiner on the "New team" form.
