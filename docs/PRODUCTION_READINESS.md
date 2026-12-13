# ELDERCARE AI production readiness

This document separates automated release checks from steps that require access to the Firebase and Google Cloud projects. A passing CI run is not proof that a production OAuth client, Firestore rules deployment, secrets, or real user accounts are configured correctly.

## Automated checks now in the repository

The GitHub Actions workflows provide the following checks:

- **Browser E2E:** desktop and mobile browser journeys using Firebase Authentication and Firestore emulators, synthetic identities, owner onboarding, role navigation, and email-restricted invitations.
- **Firestore rules:** permission and lifecycle tests against the local Firestore Emulator.
- **Dependency audit:** baseline and production-only npm audits, with compatible temporary-lockfile fixes only.
- **Production readiness:** TypeScript validation, unit tests, a production frontend build, and a smoke test that starts the actual Express production server with App Check enforcement enabled and verifies missing/invalid tokens are rejected while `/api/health` remains available.

The production smoke test verifies:
- `GET /api/health` returns the expected service status.
- The built SPA is served from the production server.
- Security response headers are present.
- Request IDs are generated or safely propagated.
- App Check middleware rejects missing and invalid API tokens, while the health endpoint remains reachable.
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

The production readiness workflow validates the production server locally in CI. A manual Google Cloud Run deployment path is now included in `.github/workflows/deploy-cloud-run.yml`; it remains disabled until the GitHub `production` environment and Google Cloud Workload Identity settings are configured. It deploys only on an explicit workflow dispatch.

### Existing AI Studio deployment observed on 2026-12-14

The Google Cloud console showed an AI Studio-managed Cloud Run service named `eldercare-ai-2` in `asia-south1`, healthy and serving traffic at [eldercare-ai-2.ai.studio](https://eldercare-ai-2.ai.studio/). The Cloud Run Security page showed **Allow public access** selected. The landing page offers Google sign-in and says it creates sample Care Circle data on first sign-in.

This is a separate deployment path from the repository's manual Cloud Run workflow; it does not prove that the deployed revision matches this repository's `main` branch. Only the public landing page was inspected. Authenticated flows, Firestore access, and sample-data behavior were not exercised. Before using real care data, confirm the deployed revision, verify Firebase authorization and rules, validate App Check, and establish retention, backup, and access controls. The user-facing project is currently on an AI Studio Starter tier with AI shared quota; moving it to pay-as-you-go may incur charges and must be approved and configured by the project owner.

## Monitoring and incident response

The Express server now writes one structured JSON log event per completed HTTP request. Events contain severity, request ID, HTTP method, route path, status code, and duration. A caller-supplied request ID is accepted only when it contains 1–64 safe ASCII letters, digits, periods, underscores, or hyphens; otherwise, a UUID is generated and returned in `X-Request-ID`.

On Cloud Run, stdout/stderr is available in Cloud Logging and request-count/latency metrics are exported to Cloud Monitoring. The Terraform configuration in `infra/monitoring` creates alert policies for HTTP 5xx traffic and elevated p99 latency. Those policies and any notification channel remain inactive until an operator applies the Terraform in the target Google Cloud project. Add an authentication-failure alert after validating the expected baseline to avoid noisy notifications. Use the response `X-Request-ID` to correlate a user's report with a server log event.

Do not log authorization headers, Firebase ID tokens, request bodies, email contents, medication details, query strings, or other health/identity data. The request logger excludes these fields. Route-specific application errors continue to emit their own error events; review the log retention and access policy before connecting logs to an external monitoring vendor.

Firebase App Check is now wired into the client and optional custom API verification:

- Register the Firebase web app in **App Check**, select **reCAPTCHA Enterprise**, and copy the public site key.
- Set `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` in the GitHub `production` environment before building/deploying. It is a public site key, not a secret.
- The Firebase client initializes App Check before Auth/Firestore and automatically refreshes tokens. Emulator runs deliberately skip App Check.
- Authenticated Express API calls send `X-Firebase-AppCheck`. The server verifies it with the Firebase Admin SDK when `APP_CHECK_ENFORCEMENT=true`; `/api/health` remains available to liveness probes.
- First deploy with enforcement off. Review App Check metrics and validate real users; only then enable enforcement in a separate manual Cloud Run deployment. Firestore enforcement is a separate Firebase Console setting and must be enabled there after reviewing metrics.
- Never commit an App Check debug token or ship the debug provider in the production build.

The repository now includes a Cloud Run Docker build/deploy workflow and Terraform alert policies for 5xx responses and high request latency. These are infrastructure definitions, not live resources until an authorized project owner configures the GitHub environment and applies them.

### Cloud Run prerequisites

Configure a GitHub Actions environment named `production` and add required reviewers before enabling deployment. Add these environment variables:

- `GCP_PROJECT_ID`, `GCP_REGION`, `AR_REPOSITORY`, `CLOUD_RUN_SERVICE`
- `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_DEPLOY_SERVICE_ACCOUNT`, `CLOUD_RUN_RUNTIME_SERVICE_ACCOUNT`
- Optional: `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`, `CLOUD_RUN_SECRETS`, `APP_CHECK_ENFORCEMENT`

Enable the Cloud Run, Cloud Build, Artifact Registry, IAM Credentials, Security Token Service, Cloud Monitoring, and Firebase App Check APIs in the target project. Set up Workload Identity Federation with an attribute condition restricted to this repository and the `production` GitHub environment; do not allow arbitrary repositories or refs to impersonate the deploy identity. Grant the deploy service account the minimum roles required to submit Cloud Build jobs, create/use Artifact Registry repositories and push images, deploy Cloud Run services, and act as the runtime service account. Grant the Cloud Build service account Artifact Registry Writer on the image repository. Grant the runtime service account the Firebase App Check Token Verifier role when App Check enforcement is enabled. Use a separate, least-privileged runtime service account, not the deploy identity.

The deployment workflow is manual-only and does not run on every push. It builds an immutable image tagged with the Git commit SHA and deploys it to Cloud Run. Configure optional application secrets as Secret Manager references in `CLOUD_RUN_SECRETS`; never put secret values in GitHub variables or the image.

### Monitoring and alerts

Cloud Run exports request-count and latency metrics to Cloud Monitoring automatically. The Terraform in `infra/monitoring` creates an alert for any 5xx traffic sustained over a five-minute alignment window and a second alert for p99 request latency above 2 seconds. An email notification channel is created when `notification_email` is supplied; otherwise alerts still create incidents in Cloud Monitoring but do not send email.

Run `terraform init`, `terraform plan`, and `terraform apply` from `infra/monitoring` with the correct project ID, service name, and an operations notification email. Confirm the policies and notification channel in Cloud Monitoring after apply. Review log-bucket retention and restrict access to logs because operational records must not contain medication or identity details.

## Still requiring external access

- Real Google sign-in, account verification, and separate-account role testing.
- Production Firestore rules deployment and a backup/restore drill.
- Live SMTP and Gemini checks, if those features are enabled.
- Production App Check registration, metrics review, and the enforcement decision in Firebase Console.
- Reconcile the AI Studio-managed service with this repository, then decide whether to keep it or migrate to the separate GitHub Cloud Run workflow after environment/WIF, service-account, domain, and secret configuration. The project owner must approve any billing-plan change.
- Applying the Terraform monitoring policies and confirming a real notification channel delivers test alerts.

These are intentionally not marked complete by emulator tests or CI.
