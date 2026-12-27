# ifc production, React Native

One codebase for iPhone, Android and the web (Expo SDK 58). It uses the same server, database and sign-in as the web app in `../web`, and shares its page rules by import. Nothing here is live or in a store.

## Run it
- `npm run web`, `npm run ios` or `npm run android` from this folder. `EXPO_PUBLIC_SITE_URL` points a phone build at a different server.
- `npm run preview` makes `../preview/ifc-native-preview.html`: the real screens with an invented production inside, in one file.
- `../preview/sizes.html` shows that file at each device size.
- The rules without a screen (`src/lib/layout.js`, `schedule.js`, `screens.js`) are tested in `../test/native.test.mjs`.

## The frame
`src/components/Workspace.jsx` holds every signed-in screen: a panel on each side of the work, the schedule under it, and Story, Prep, Shoot, Post and Delivery along the bottom. Only the window's size picks the layout, never the device's name:

| Layout | When | What you see |
|---|---|---|
| desk | 1200 wide or more | both panels, the schedule, the pages |
| two-pane | 800 to 1199 wide | left panel beside the work, Inspector slides over |
| wide | 600 to 799 wide | the work, both panels slide over |
| compact | under 600 wide | the same, for one hand |
| short | under 480 tall | a phone on its side: the pages move to the left edge |

A panel someone opens or closes stays that way when the phone unfolds and folds again, and so does whatever they were typing. A screen can ask for its right panel to be the one that stays beside the work (`beside="right"`), as an idea does for its guide.

## What's here
Sign-in with an emailed code, the studio dashboard, the project frame with its five pages, the module switches, the Story Department (napkin ideas, imported scripts, the guide's place, and turning either into a project), Production Business Setup (opens once the script is marked done), What You Got with your profile (people, places and gear for the whole studio), Script & Breakdown (scenes from an uploaded draft and what each one needs), the Shot List (setups A to K, shots grouped the way they're filmed), Call Sheets (each shoot day in five steps, the sheet beside them, one link per person that opens as a small phone page, who opened and confirmed, templates, weather, the production report), Chain of Title (each agreement checked against the approved original, rights and releases, the details every deal memo shares, templates, and a packet to print or save as a spreadsheet), Rates & Timecards (rates each person accepts, a day at a time, approve or send back, pay rules, and a file of approved hours for payroll), Expenses (receipts, petty cash, who to pay back), the Budget Report (planned against approved spending), the Script Editor (write in screenplay format, scenes, comments, history, title page, exports, locked scene numbers, revision colors, and sending the scenes to Script & Breakdown), Cast & Crew (invite, profile, deal memo, signing, a guardian for anyone under 18, and the copies and credit each person is owed after the shoot), and Logline, premise and beats (`story_plan`, the first module built here first: genre, type and length, the version being told, loglines, the premise, and beats the writer writes, moves and takes out; it works on an idea or a project, and nothing in it is required). Any other screen opens the web version until it moves here. A module that is off stays out of sight. The story board, timeline and character bible (`story_board`) work on those same beats: cards in a row for each story, cards you can park, a timeline that shows open time, and a page for each character. On a phone the board becomes a list, and holding a card moves it. The script opens beside those beats (`beat_script`): a strip of beats above the page, a color down the side of each beat's lines, and a list to tap. Moving a beat, in the script or on the board, moves its pages, and each new join stays marked until someone says it reads well. A beat with no pages yet can start its own, and lines already written can be tied to a beat. The director's vision book (`vision_book`) belongs to the idea and follows it into a project: how the film should feel, a statement, a wall of reference pictures (your own, or a link to where you saw one; ShotDeck opens in its own site), looks with their colors, light and camera, and which look each scene has. Pictures are shrunk on the device first, their hidden details are dropped, and their colors can be picked straight out of them. It opens from the first day; scenes can be given a look once Script & Breakdown has them, and the look then shows in the breakdown and the shot list. The dashboard (`my_dashboard`) is where a person lands once it's on: their next call time with one tap to confirm it, everything waiting on them across every project, their next days, the projects they're on, their studios, their profile and gear, and one schedule with a lane for each project. What counts as waiting is decided in one place, `worker/src/needs.js`, and worded in `src/lib/home.js`. Super Admin (`/admin`) has the module switches, who may start a studio, every studio, every person and the latest activity. Members' own AI keys will be added here when the guide is built; there is no place for one yet.

## Still to do before a store build
- The app's id (`org.theindiefilmcollective.production`) is a placeholder until the store accounts exist.
- Google and Facebook sign-in show on the web only: the community sign-in service has to accept the app's own return address first. Apple then asks for Sign in with Apple beside them.
- Privacy and terms links on sign-in and in the account panel, once those pages exist. The delete-account screen, once its server part is in.
- Nothing has run on a real phone or tablet yet. The iPhone and Android bundles build.
- PDF scripts are read in a browser only. On a phone or tablet the app says so and points to Final Draft, Fountain or a computer.
- Talking: a browser uses its own speech recognition; on a phone or tablet it's the microphone on the keyboard, so the app asks for no microphone permission. Real AI voice comes with the guide's AI service.
- Never write "free" about the app in a screen. Say "no charge" where it has to be plain.
