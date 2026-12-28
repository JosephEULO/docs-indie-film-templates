# ifc production: build log

What was built, when, and where it stands. Newest last. Times are US Eastern. `BUILD-PLAN.md` says what is live, what is switched off and what is left; `DEPLOY.md` says how things go live. No keys, account ids or personal details belong in here.

**Where it stands, December 28, 2026:** live version 15, with 16 of 35 switches on. The React Native app is on `claude/react-native-app`: built, switched off, not live, not tried on a real phone.

## November 18 to 26, 2026: planning
- The app's purpose, who it's for, the module map and the onboarding flow. It has its own site and its own database, and members sign in with their community account.
- November 19: four money modules added to the plan (rates, timecards for export, expenses, a live budget report).
- November 26: five call sheet add-ons added to the plan, texting included.

## December 2 to 4, 2026: the first version goes live
- **December 2.** First version: studios, project setup, cast and crew, script and breakdown, shot list, call sheets, Super Admin. Database made, 23 tables. First build live, then the studio address. Google and Facebook sign-in through the community's service (staging then). `8794f64` to `f23559c`
- **December 3.** The two secrets were typed in and sign-in was switched on. Small safety fixes after a code check by the community build. `0796eb9` Then Chain of Title, call sheet add-ons, rates, timecards, expenses, budget report and Script Editor, each with its own switch, off. 81 tests. `3ed84c2` to `3882d1e`
- **December 4.** Their tables went into the live database (44 in all) and the code went live. Later that day ten of them were turned on. Texting stayed off, because no text provider is set up. First build plan. `fde9b87`, `8b0ef77`

## December 12, 2026: sign-in
- The live app moved from the community's staging sign-in service to its production one.

## December 27, 2026: the workflow, and the move to React Native
- **Morning.** The repo's sign-in setting was brought in line with the live app, version 12. `ec9ea1e` Starting a studio became invite only, with a request step and an access list, version 13. `2a1e1d7`, `0f64b16`
- **Built and put on hold:** the December 23 agreements and actor delivery dates, on `claude/project-thread-7c9k01`. Not merged, not live.
- **11:40 AM.** The five pages along the bottom, the Story Department and the guide's place went live, switched off, version 14. `99eafcd` to `3b30cc9`
- **11:52 AM.** Production business setup went live, switched off, version 15. This is still the live version. `44c1a01` to `87c8065`
- **12:14 PM.** What You Got was built. Its tables and switch are live, its code is not. `f0ba58d` to `125dea2`
- **After that.** The build moved to React Native: one app for iPhone, Android and the web, on its own branch. No new web screens after this. First screens: sign-in, the studio dashboard, the five pages. `aecb33b` to `6a49c1c`
- **Account deletion, reports, blocking and accepting terms**, server part. A deletion is held for 30 days and then finishes by itself. `6dcfa73`, `573b237`, `2b6b873`
- **By 2:35 PM** every earlier module had come across: Story Department, business setup, What You Got, Cast & Crew, Script & Breakdown, Shot List, Call Sheets, Chain of Title, rates and timecards, expenses, the budget report and the Script Editor. `404c212` to `6cffe75`
- **Afternoon and evening, new modules, all switched off:**
  - Logline, premise and beats. `84ec9be`
  - Story board, timeline and characters. `bf23b9b`
  - Script beside its beats. `e5987ad`
  - Director's vision book. `9e98e65`
  - A dashboard for each person, and Super Admin in the app. `16b10c9`
  - Dates board. `72876ab`
  - Activity log. `a6bb58e`
  - Production binder. `6b6ccc5`
  - Project settings and new project setup. `a8cc0f5`
  - Screens for your account, deleting it, reports, blocks and terms. `8021702`
  - Story guide on each person's own Claude, Gemini or OpenAI key. `32edcfc`
  - Script review, score and lock. `b0532ea`
  - Protect and register a script. `f35d4ea`
  - AI breakdown and the shooting schedule. `1bcae21`
  - Floor plans, storyboards and previs. `6b03776`
  - Two budgets. `4ea8224`
  - Casting and the union check. `7b7da9d`
  - Get ready to shoot. `e0eaf61`
  - Information page, fuller call sheets and the slate. `df6494a`, `42fe1cb`
  - Post: footage, cuts and locks, effects, color, sound. `b9982a3`
  - Marketing kit, the film's page and listings. `96c4be7`
  - Festivals. `a2ee647`
  - Distribution. `79e58b1`
  - Send it out. `2b2d991`
  - Archive copy. `b43ca40`
  - Cash in, cash out. `5cc674b` to `88a162a`

## December 28, 2026
- A studio's owner can read the activity log of their own studio and never another's. Super Admins still see every studio. The server checks it, not only the screen. Closed reports stay between Super Admins. `7c074c6`
- Fixed: "Show older" was missing from the activity log until a filter was picked.
- Every file in the shared project folder was compared with this repo. All of the app's code was already here.
- The build plan and the go-live notes were checked against the code and the live app and corrected. This log was added.
- 501 tests pass on a stand-in for Cloudflare. The iPhone and Android versions build.

## Not done, so nobody assumes it was
- None of migrations 0011 to 0036 has been run on the live database, and none has been tried on Cloudflare's own.
- No real AI key, film upload, YouTube or Vimeo send, time stamp or DaVinci project has been tried. All of those ran on stand-ins.
- Nothing has run on a real phone, tablet or folding phone.
- The signed-in screens on the live site have not been confirmed in a browser.

## December 28, 2026, protocol v2.1.0 (DUET-SYNC-210)

- The branch now carries DEV Master Protocol v2.1.0 and its architecture, module and error records are filled in from the code. No app code changed.
- Why the Cloudflare check is red on this branch: the web build passes, then the preview command isn't in the installed wrangler. It doesn't deploy anything and says nothing about the code.
- Not run here: the full test run. The 501 passing tests are from earlier the same day.
