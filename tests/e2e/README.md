# Browser end-to-end tests
Use the Firebase Authentication and Firestore emulators with a disposable demo project. The browser test harness explicitly routes Firebase Auth and Firestore to local emulators; it does not use the production Firebase project.

## Run locally

1. Install dependencies and the Playwright Chromium browser:
   `npm install`
   `npx playwright install chromium`
2. Run the browser suite (the Firebase CLI starts and stops the emulators):
   `firebase emulators:exec --only auth,firestore --project demo-eldercare-e2e "npm run test:e2e"`

The tests use synthetic Google provider identities such as `owner.e2e@example.test`. The Google sign-in popup is served by the Firebase Auth Emulator. Firestore is reset between tests through the emulator-only REST endpoint.

## Coverage

- Google sign-in and first-time owner Care Circle provisioning.
- Owner dashboard switching between Elderly, Caretaker, and Family views.
- Email-restricted invite creation and denial for a mismatched Google identity.
- Successful invited Family membership, with the assigned role locked in the browser UI.

This suite validates application journeys and complements `npm run test:rules`, which verifies Firestore permissions directly. It does not replace production OAuth configuration checks or manual verification with a real Google account.
