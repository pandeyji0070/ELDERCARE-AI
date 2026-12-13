<div align="center">

<img src="assets/eldercare-banner.svg" alt="ELDERCARE AI — Elderly Care and Medication Management" width="100%" />

[![React](https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%2B%20Firestore-FFCA28?style=for-the-badge&logo=firebase&logoColor=222)](https://firebase.google.com/)
[![Express](https://img.shields.io/badge/Express-4-222222?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)

**Care, connected. Every day.**

*A shared elderly-care workspace for residents, caretakers, and families.*

</div>

---

## 📑 Contents

- [About ELDERCARE AI](#-about-eldercare-ai)
- [The problem](#-the-problem)
- [Key features](#-key-features)
- [Care Circle access matrix](#-care-circle-access-at-a-glance)
- [System architecture](#-how-the-system-works)
- [Technology stack](#-technology-stack)
- [Authentication and security](#-authentication-and-security)
- [Demo SOS safety note](#-important-demo-sos-is-not-emergency-dispatch)
- [Getting started](#-getting-started)
- [Build and run](#-build-and-run)
- [Server API](#-server-api)
- [Application unit tests](#-application-unit-tests)
- [Automated Firestore security-rule tests](#-automated-firestore-security-rule-tests)
- [Validation checklist](#-validation-checklist)
- [Production readiness](#production-readiness)
- [Prototype scope and limitations](#-prototype-scope-and-limitations)
- [Contributing](#-contributing)
- [License](#-license)

---

## 💙 About ELDERCARE AI

**ELDERCARE AI** is a mobile-first elderly care and medication management prototype that brings elderly users, caretakers, and family members into a shared **Care Circle**.

The application provides role-specific dashboards for managing medication schedules, recording doses, following adherence history, coordinating doctor appointments, and sharing care updates. It also includes an optional Gemini-powered health-routine assistant and configurable email notifications.

The project is designed to support day-to-day care coordination. It is not a medical device, does not replace a clinician, and should not be treated as an emergency-response service.

## 🎯 The problem

Medication routines and care coordination can become difficult when information is spread across different people and conversations. Missed doses, appointment changes, and important updates may not reach everyone involved in a person's care.

ELDERCARE AI brings these workflows into one shared workspace so that the elderly user, caretaker, and family can work from the same care information—with permissions based on their role.

## ✨ Key features

### 👵 Elderly user dashboard

- View the daily medication schedule.
- Mark a dose as taken or pending.
- Review upcoming doctor appointments.
- View the day's care routine.
- Ask the AI routine assistant a question when the Gemini integration is configured.
- Trigger a clearly labelled **Demo SOS** alert for the Care Circle.

### 🧑‍⚕️ Caretaker dashboard

- Create, edit, and manage medication regimens.
- Record medication doses and review today's dose tracking.
- View and acknowledge missed-medication alerts.
- Manage doctor appointments and their status.
- Review and acknowledge or resolve Demo SOS events.
- Contact the elderly user using the saved contact details.

### 👨‍👩‍👧 Family dashboard

- Review medication adherence and care activity.
- View the seven-day adherence trend and medication-wise summaries.
- Review doctor visits and appointment history.
- Export available care reports as PDF.
- Generate and save AI-assisted care routines when Gemini is configured.
- Invite family or caretaker members to a Care Circle.
- Manage member roles, invitations, emergency contacts, and notification preferences.
- Configure and test email notification settings.

### 🤝 Care Circle collaboration

- Create or join a shared Care Circle using an invitation code or link.
- Support the elderly, caretaker, and family roles.
- Keep care records scoped to their Care Circle.
- Synchronise shared member information and access permissions.
- Apply role-aware access controls to medication, appointment, dose, SOS, and routine records.

### 🧭 Care Circle access at a glance

The table below summarises the intended role permissions documented in `security_spec.md` and implemented through the Firestore rules. It is a quick reference; the rules remain the source of truth for individual operations.

| Area | Owner / Caretaker | Family | Elderly |
|---|---|---|---|
| Medication records | Create, read, update, delete | Read only | View schedule |
| Dose tracking | Record doses and manage missed-dose alerts | Read only | Log or undo own pending/taken doses only |
| Doctor appointments | Create, read, update, delete | Read only | View appointments |
| Care Circle profile | Manage care profile, including clinical fields | Update permitted contact and notification fields only | No clinical profile edits |
| Demo SOS events | Acknowledge and resolve | Acknowledge and resolve | Trigger a Demo SOS event |
| AI routines | Governed by the configured role rules | Save and delete routines | Read assigned routines |

**Important permission boundaries:** elderly users cannot overwrite missed/skipped dose logs or change missed-dose alert acknowledgement. Family members cannot modify clinical demographics such as the resident's name, age, blood type, or allergies. Invitation acceptance is bound to the invited role and, where configured, the invited email.

### 🗂️ Care data model

Care records are grouped under a Care Circle rather than being stored as one global shared dataset.

```text
users/{userId}
circleInvites/{inviteCode}

careCircles/{circleId}
├── members/{memberUid}
├── medications/{medicationId}
├── doseLogs/{logId}
├── appointments/{appointmentId}
├── sosEvents/{sosId}
├── notificationLogs/{logId}
└── aiRoutines/{routineId}
```

This structure keeps the resident's care information scoped to its parent Care Circle. Firestore rules check verified identity, membership, and role-specific permissions on the relevant paths.

### 🔔 Alerts and AI assistance

- Track notification delivery status.
- Send configured email notifications through SMTP.
- Dispatch Care Circle alerts for supported events.
- Generate structured morning, afternoon, and evening routine suggestions with Gemini.
- Save generated routines for later review.

**Optional integrations:** Live Gemini generation requires a server-side `GEMINI_API_KEY`. Actual email delivery requires SMTP credentials. The app reports configuration status rather than assuming these integrations are active.

## 🔄 How the system works

The diagram below describes the current application architecture at a high level.

<div align="center">
  <img src="assets/eldercare-architecture.svg" alt="ELDERCARE AI Care Circle architecture showing the three user roles, React dashboards, Firebase Authentication, Cloud Firestore, Express API, and optional Gemini and SMTP integrations" width="100%" />
  <sub>High-level architecture of the current application. Gemini and SMTP are optional integrations.</sub>
</div>

## 🧰 Technology stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React 19, TypeScript 7 | Role-specific application interface |
| Build tooling | Vite 8 | Development server and production build |
| Styling | Tailwind CSS 4 | Responsive UI styling |
| Icons and motion | Lucide React, Motion | Interface icons and animations |
| Authentication | Firebase Authentication | Google sign-in and user identity |
| Database | Cloud Firestore | Care Circle and care records |
| Backend | Node.js, Express 4, TypeScript | Authenticated server-side API |
| AI integration | Google Gemini via `@google/genai` | Optional structured care-routine generation |
| Email | Nodemailer | Optional SMTP notification delivery |
| PDF reports | jsPDF, jsPDF AutoTable | Export care reports |

## 🔐 Authentication and security

Security is an important part of a shared care workspace. The repository includes Firestore rules and a separate security specification.

- **Verified sign-in:** The application uses Firebase Authentication with Google sign-in. Workspace setup requires a verified email address.
- **Role-based permissions:** Access is based on Care Circle ownership and the member's assigned role.
- **Default-deny rules:** `firestore.rules` starts with a deny-all fallback and then defines the allowed operations for specific collections.
- **Server-side verification:** Express API routes verify Firebase ID tokens and check Care Circle membership and role permissions.
- **Rate limiting:** Notification and AI API routes use per-user rate limiting.
- **Restricted notification targets:** Server-side notification logic limits recipients to the configured Care Circle notification email or the permitted caller address.
- **Secret handling:** Gemini and SMTP credentials belong in server environment variables or the deployment secrets manager—not in frontend source code.

Review [security_spec.md](security_spec.md) and [firestore.rules](firestore.rules) before using real personal or care information. Firestore rules must be published to the correct Firebase project and tested against the intended database.

## 🚨 Important: Demo SOS is not emergency dispatch

The SOS flow in this repository is explicitly a **software demonstration**. It records a Demo SOS event in the Care Circle workflow for caretaker and family review.

It does **not** contact emergency services, ambulance providers, or a public emergency dispatcher. The interface includes a call link to the saved primary emergency contact, but that is separate from emergency dispatch.

Do not rely on this prototype as an emergency-response system. In a real emergency, contact the appropriate local emergency service directly.

## 🚀 Getting started

### Prerequisites

- Node.js **24.12 or later** (satisfies the Vite 8 requirement and enables Node's built-in TypeScript type stripping for the current production start script)
- npm
- A Firebase project with Authentication and Cloud Firestore configured
- A Google sign-in provider enabled in Firebase Authentication

Vite's current compatibility requirements are documented in the [official Vite guide](https://vite.dev/guide/). 

### 1. Clone the repository

```bash
git clone https://github.com/pandeyji0070/ELDERCARE-AI.git
cd ELDERCARE-AI
```

### 2. Install dependencies

```bash
npm install
```

The repository also contains a `bun.lock` file for Bun-based dependency installation.

### 3. Configure Firebase

The frontend and server read the Firebase project configuration from `firebase-applet-config.json`.

Before running the application, make sure this file contains the configuration for the Firebase project you intend to use, including its project ID, web app configuration, and Firestore database ID.

In the Firebase console:

1. Enable Google as a sign-in provider in Firebase Authentication.
2. Create or select the Firestore database used by the app.
3. Publish and test the rules in [firestore.rules](firestore.rules) against that same project and database.
4. Add the local development host to Firebase Authentication's authorised domains when required.

Only use test or synthetic records while configuring and validating the project.

### 4. Configure environment variables

Copy the example file:

**Windows (Command Prompt):**

```cmd
copy .env.example .env
```

**Windows (PowerShell), macOS, or Linux:**

```bash
cp .env.example .env
```

The example file documents these variables:

| Variable | Required? | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Optional for core app; required for live AI generation | Server-side Gemini API access |
| `APP_URL` | Hosting/configuration value | Public URL where the app is hosted |
| `SMTP_HOST` | Optional | SMTP server hostname |
| `SMTP_PORT` | Optional | SMTP server port; example uses 587 |
| `SMTP_SECURE` | Optional | Whether to use a secure SMTP connection |
| `SMTP_USER` | Optional | SMTP username |
| `SMTP_PASS` | Optional | SMTP password |
| `SMTP_FROM` | Optional | Sender address for email alerts |

For local development, add the values you actually have to `.env`. Gemini and SMTP integrations can remain unconfigured while you work on the core Firebase workflows.

**Never commit real API keys, SMTP passwords, or other secrets.** The checked-in `.env.example` contains placeholders, not working credentials.

### 5. Start the application

```bash
npm run dev
```

The development server starts the Express application and mounts Vite middleware. By default, the app listens on:

[http://localhost:3000](http://localhost:3000)

The backend health endpoint is:

[http://localhost:3000/api/health](http://localhost:3000/api/health)

A successful health response has the form:

```json
{
  "status": "ok",
  "service": "eldercare-ai"
}
```

## 🏗️ Build and run

### Type-check the project

```bash
npm run lint
```

### Create a production frontend build

```bash
npm run build
```

The Vite production assets are generated in `dist/`.

### Start the production server

The package defines a production start script:

```bash
npm run start
```

The Express server serves the built `dist/` directory in production and listens on the `PORT` environment variable (default: `3000`). Configure the production environment and secrets before starting it. The package's current start script uses Unix-style environment assignment; on Windows, use a compatible shell or adjust the script before using it there. Node's built-in TypeScript support strips erasable TypeScript syntax but does not type-check the server; run `npm run lint` separately for the TypeScript check.

## 🔌 Server API

The current Express server exposes these routes:

| Method | Endpoint | Authentication | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | Service health check |
| GET | `/api/notifications/status` | Required | Check SMTP notification configuration |
| GET | `/api/ai/status` | Required | Check Gemini configuration |
| POST | `/api/notifications/send` | Required | Send a permitted test email |
| POST | `/api/notifications/dispatch-alert` | Required | Dispatch a supported Care Circle alert |
| POST | `/api/ai/routine` | Required | Generate a structured AI health routine |

Authenticated requests use a Firebase ID token in the `Authorization: Bearer <token>` header. API routes also enforce the relevant Care Circle authorisation checks.

## 📁 Project structure

```text
ELDERCARE-AI/
├── .github/
│   └── workflows/
│       └── firestore-rules.yml
├── assets/
│   ├── eldercare-banner.svg
│   └── eldercare-architecture.svg
├── src/
│   ├── assets/images/          # App profile images
│   ├── components/
│   │   ├── CaretakerDashboard.tsx
│   │   ├── ElderlyDashboard.tsx
│   │   ├── FamilyDashboard.tsx
│   │   ├── AdherenceCalendar.tsx
│   │   ├── SosModal.tsx
│   │   └── ToastBanner.tsx
│   ├── lib/
│   │   ├── analytics.ts
│   │   ├── apiClient.ts
│   │   ├── careService.ts
│   │   ├── firebase.ts
│   │   └── pdfExport.ts
│   ├── App.tsx
│   ├── main.tsx
│   ├── index.css
│   └── types.ts
├── .env.example
├── firebase.json
├── firestore.rules
├── tests/
│   ├── firestore-rules.test.mjs
│   └── unit/
│       └── analytics.test.ts
├── security_spec.md
├── firebase-applet-config.json
├── server.ts
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 🧪 Application unit tests

The application includes deterministic unit tests for its medication scheduling and adherence calculations.

Run them with:

```bash
npm run test:unit
```

The current unit suite checks:

- Local date and time formatting.
- Taken-late medication detection and threshold handling.
- Overdue schedule calculations.
- Today's medication ordering and effective statuses.
- Exclusion of inactive medicines and yesterday's dose logs from today's schedule.
- Seven-day adherence totals, rate calculations, time-slot breakdown, and low-stock filtering.

The date-window helper accepts a reference date so tests can use fixed dates instead of depending on the machine clock.

## 🧪 Automated Firestore security-rule tests

The repository includes an emulator-based test suite for `firestore.rules`. It uses a demo Firebase project ID and the local Firestore Emulator, so these tests do **not** read or modify production Firestore data.

### Prerequisites

- Node.js 24.12 or later
- npm
- Java JDK 21 or later (required by the current Firebase Emulator runtime)

### Run the tests

Install dependencies:

```bash
npm install
```

Run the Firestore rules test suite:

```bash
npm run test:rules
```

The script starts the Firestore Emulator, loads the checked-in `firestore.rules`, runs the Node test suite, and shuts the emulator down when the tests finish.

The current suite covers:

- Unauthenticated and unverified access denial.
- Private user-profile isolation and blocked profile listing.
- Care Circle member access and outsider denial.
- Caretaker medication writes and family read-only boundaries.
- Elderly stock-count limits and dose-log restrictions.
- Family contact-setting permissions versus protected clinical fields.
- Confirmed-only Demo SOS creation and terminal-state protection.
- Care Circle owner onboarding and owner membership creation.
- Email-bound invitation creation, acceptance, profile linking, and member UID synchronisation.
- Post-join family read access with medication-write denial.
- Revoked invitation replay denial and invite role binding.

A GitHub Actions workflow runs this suite when relevant rules, test, Firebase configuration, or package files change.

## Production readiness

See [docs/PRODUCTION_READINESS.md](docs/PRODUCTION_READINESS.md) for the production Google OAuth checklist, distinct test-account verification, hosting configuration, health checks, structured request logs, and external steps that cannot be completed by emulator CI.

The repository now includes a mobile-browser test and a production-server smoke workflow. These checks do not deploy the app or validate real Google accounts.

## 🧪 Validation checklist

Before a demo or deployment, verify the following using test accounts and synthetic data:

- [ ] Google sign-in works with a verified account.
- [ ] A Care Circle can be created and loaded.
- [ ] Invite codes and links assign the intended role.
- [ ] Elderly, caretaker, and family permissions behave as expected.
- [ ] Medication and dose updates persist after refresh.
- [ ] Adherence calendar and PDF export show the expected records.
- [ ] Appointment creation, updates, and reminders work.
- [ ] Demo SOS is logged and can be acknowledged or resolved.
- [ ] AI routine generation reports configuration-pending state when Gemini is not configured.
- [ ] Email notification status is accurate when SMTP is not configured and when it is configured.
- [ ] Firestore rules reject unauthenticated, unverified, cross-Circle, and unauthorised role operations.
- [ ] No real medical or personal data is used until security and privacy review is complete.

The repository contains a security specification, but the checklist above should be executed in the target Firebase project before production use. Do not assume that a documented control has been deployed or independently tested.

## ⚠️ Prototype scope and limitations

- Demo/sample data may be used for demonstration.
- Gemini routine generation depends on a valid server-side API key.
- Real email delivery depends on a correctly configured SMTP provider.
- Demo SOS does not trigger emergency dispatch.
- Care Circle sharing and invitation flows should be verified end-to-end with separate test accounts.
- The prototype is not a substitute for professional medical advice, diagnosis, treatment, or emergency services.
- Before any real-world use, complete security testing, privacy review, operational monitoring, backup planning, and a clear data-retention policy.

## 🧭 Possible next steps

- Verify production Google OAuth with separate, verified owner, caretaker, and family test accounts.
- Deploy to a selected hosting provider after production secrets, Firestore rules, backups, and DNS/TLS are configured.
- Connect structured server logs to a monitored log sink and configure alerts for elevated 5xx rates and latency.
- Evaluate Firebase App Check and only enforce it after production traffic metrics have been reviewed.
- Review accessibility and usability with elderly users and caretakers.

## 🤝 Contributing

Bug reports, suggestions, and improvements are welcome.

1. Open an issue describing the problem or proposed improvement.
2. For changes involving permissions or care data, explain the security implications.
3. Submit a pull request with a clear summary and relevant test evidence.

## 📄 License

A `LICENSE` file is not currently present in this repository. Add and confirm the project's intended license before redistributing or accepting external contributions.

---

<div align="center">

**ELDERCARE AI**

*Supporting everyday care through better coordination.*

[Repository](https://github.com/pandeyji0070/ELDERCARE-AI) · [Security Specification](security_spec.md) · [Firestore Rules](firestore.rules)

</div>
