# ELDERCARE AI production readiness

This document separates automated release checks from steps that require access to the Firebase and Google Cloud projects. A passing CI run is not proof that a production OAuth client, Firestore rules deployment, secrets, or real user accounts are configured correctly.

## Automated checks now in the repository

The GitHub Actions workflows provide the following checks:

- **Browser E2E:** desktop and mobile browser journeys using Firebase Authentication and Firestore emulators, synthetic identities, owner onboarding, role navigation, and email-restricted invitations.
- **Firestore rules:** permission and lifecycle tests against the local Firestore Emulator.
- **Dependency audit:** baseline and production-only npm audits, with compatible temporary-lockfile fixes only.
- **Production readiness:** TypeScript validation, unit tests, a production frontend build, and a smoke test that starts the actual Express production server.

The production smoke test verifies:
- `GET /api/health` returns the expected service status.
- The built SPA is served from the production server.
- Security response headers are present.
- Request IDs are generated or safely propagated.
- Structured request-finish logs are emitted without request bodies, query strings, or authorization headers.

The health endpoint is a **liveness check**. It does not prove that Google OAuth, Cloud Firestore, SMTP, Gemini, or any external integration is reachable.

## Verify real Google OAuth

These actions must be completed by someone with access to the Firebase and Google Cloud projects. The CI Auth Emulator is not a substitute for this check.

1. In Firebase Console, open **Authentication → Sign-in method** and enable the Google provider. Set the support email and verify the provider configuration belongs to the Firebase project in `firebase-applet-config.json`.
2. Open **Authentication → Settings → Authorized domains**. Add the exact production hostname (hostname only; do not include a scheme or path). Do not leave `localhost` authorized in a production project unless there is a documented operational reason. Firebase notes that new projects created after April 28, 2025 do not receive `localhost` as an authorized domain by default.
3. In Google Cloud Console, open **Google Auth Platform** and review the app name, support/contact information, audience, publishing status, and requested scopes. Keep scopes to the identity information the app actually needs (Google sign-in identity: email/profile/openid). If the audience is External and the app is in Testing, add each intended test account where required by Google's current OAuth status rules.
4. Confirm the production hostname, Firebase `authDomain`, and Google sign-in provider configuration agree. Do not copy OAuth client secrets into the repository or frontend bundle.
5. Use three distinct, verified Google test accounts in separate browser profiles: one owner, one caretaker, and one family member. Sign in as the owner, create an email-bound caretaker invitation and a family invitation, then redeem each invitation using the matching account. Verify that a different Google account cannot redeem an email-restricted invitation, and that invited accounts cannot switch to an unassigned role.
6. Sign out and sign back in for each account. Verify that memberships, permissions, and the displayed role persist. Use synthetic care records only; do not use a person's actual medical or identity data for this test.

Record the date, Firebase project ID, production hostname, test-account roles, and pass/fail outcome in the deployment change record. Do not record passwords, ID tokens, OAuth secrets, or personal health information.

## Deployment configuration checklist

Before deploying the Node.js service:

- Use Node.js 24.12 or later, build with `npm run build`, and start with `npm run start`.
- Configure the production `PORT` supplied by the hosting platform.
- Provide `firebase-applet-config.json` for the intended Firebase project and database.
- Store `GEMINI_API_KEY` and SMTP credentials in the hosting platform's secret manager only when those optional integrations are enabled. The `.env.example` file lists the supported names.
- Confirm Firestore rules have been deployed to the exact production database. CI tests the checked-in rules in an emulator; it does not publish rules to Firebase.
- Confirm a backup/restore procedure, retention policy, access review, incident owner, and user-support contact before loading any real care data.
- Treat Demo SOS as an in-app demonstration only; it does not contact emergency services.

The new production readiness workflow validates the production server locally in CI. It does not deploy to a hosting provider because no production target, deployment credentials, or approval gate has been configured in this repository.

## Monitoring and incident response

The Express server now writes one structured JSON log event per completed HTTP request. Events contain severity, request ID, HTTP method, route path, status code, and duration. A caller-supplied request ID is accepted only when it contains 1–64 safe ASCII letters, digits, periods, underscores, or hyphens; otherwise, a UUID is generated and returned in `X-Request-ID`.

This is deliberately provider-neutral. Configure the hosting platform to retain stdout/stderr logs, then create alerts for sustained HTTP 5xx responses, repeated authentication failures, and unexpected increases in request latency. Use the response `X-Request-ID` to correlate a user's report with a server log event.

Do not log authorization headers, Firebase ID tokens, request bodies, email contents, medication details, query strings, or other health/identity data. The request logger excludes these fields. Route-specific application errors continue to emit their own error events; review the log retention and access policy before connecting logs to an external monitoring vendor.

Firebase App Check is a recommended additional abuse-control layer, complementary to Authentication and Firestore Rules. For a web deployment, register the web app with an appropriate reCAPTCHA Enterprise provider, observe App Check metrics first, and only enable enforcement after legitimate production traffic is verified. Never commit an App Check debug token or ship the debug provider in the production build.

## Still requiring external access

- Real Google sign-in, account verification, and separate-account role testing.
- Production Firestore rules deployment and a backup/restore drill.
- Live SMTP and Gemini checks, if those features are enabled.
- Production App Check registration, metrics review, and enforcement decision.
- Hosting-provider deployment, DNS/TLS, secret configuration, log retention, and alert routing.

These are intentionally not marked complete by emulator tests or CI.
