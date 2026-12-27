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

A panel someone opens or closes stays that way when the phone unfolds and folds again.

## What's here
Sign-in with an emailed code, the studio dashboard, the project frame with its five pages, and the module switches. Any other screen opens the web version until it moves here. A module that is off stays out of sight.

## Still to do before a store build
- The app's id (`org.theindiefilmcollective.production`) is a placeholder until the store accounts exist.
- Google and Facebook sign-in show on the web only: the community sign-in service has to accept the app's own return address first. Apple then asks for Sign in with Apple beside them.
- Privacy and terms links on sign-in and in the account panel, once those pages exist. The delete-account screen, once its server part is in.
- Nothing has run on a real phone or tablet yet.
- Never write "free" about the app in a screen. Say "no charge" where it has to be plain.
