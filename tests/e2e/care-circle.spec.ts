import { expect, test, type Browser, type Page } from '@playwright/test';

const projectId = 'demo-eldercare-e2e';
const authEmulator = 'http://127.0.0.1:9099';
const firestoreEmulator = 'http://127.0.0.1:8080';

async function signInWithGoogle(
  page: Page,
  email: string,
  displayName: string,
  path = '/'
) {
  await page.goto(path);

  const signInButton = page.getByRole('button', {
    name: 'Sign In with Google',
    exact: true,
  });
  await expect(signInButton).toBeEnabled();

  // The Auth Emulator serves a local Google provider page for the real
  // signInWithPopup flow; this is not a production Google account.
  const popupPromise = page.waitForEvent('popup');
  await signInButton.click();
  const popup = await popupPromise;
  await popup.waitForLoadState('domcontentloaded');

  const addAccountButton = popup.locator('#add-account-button');
  await expect(addAccountButton).toBeVisible();
  await addAccountButton.click();

  await popup.locator('#email-input').fill(email);
  await popup.locator('#display-name-input').fill(displayName);

  const popupClosed = popup.waitForEvent('close');
  await popup.getByRole('button', {
    name: 'Sign in with Google.com',
    exact: true,
  }).click();
  await popupClosed;

  await expect(page.getByText(email, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Care Circle for/)).toBeVisible();
}

async function newTestPage(browser: Browser) {
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1440, height: 1000 },
  });
  return { context, page: await context.newPage() };
}

async function resetEmulatorEndpoint(
  request: Parameters<typeof test.beforeEach>[0] extends never ? never : any,
  url: string,
  serviceName: string
) {
  let lastFailure = 'No response received';
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await request.delete(url, { timeout: 10_000 });
      if (response.ok()) return;

      const body = (await response.text()).slice(0, 300);
      lastFailure = `HTTP ${response.status}: ${body}`;
      if (response.status !== 429 && response.status < 500) break;
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error);
    }

    await new Promise((resolve) => setTimeout(resolve, attempt * 300));
  }

  throw new Error(`${serviceName} emulator reset failed after 3 attempts: ${lastFailure}`);
}

test.beforeEach(async ({ request }) => {
  // Clear only the local emulators. Retries handle short-lived emulator startup/load
  // blips; diagnostics preserve the status/body if the emulator remains unavailable.
  await resetEmulatorEndpoint(
    request,
    `${authEmulator}/emulator/v1/projects/${projectId}/accounts`,
    'Authentication'
  );
  await resetEmulatorEndpoint(
    request,
    `${firestoreEmulator}/emulator/v1/projects/${projectId}/databases/(default)/documents`,
    'Firestore'
  );
});

test('Google sign-in provisions an owner Care Circle and all three dashboard views work', async ({
  page,
}) => {
  await signInWithGoogle(page, 'owner.e2e@example.test', 'E2E Owner');

  await expect(page.getByRole('heading', { name: /Hello, Margaret Vance/ })).toBeVisible();

  const roleSelector = page.getByRole('navigation', {
    name: 'Dashboard role selector',
  });

  await roleSelector.getByRole('button', { name: 'Caretaker', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Medication Schedule & Care Triage' })
  ).toBeVisible();

  await roleSelector.getByRole('button', { name: 'Family & AI', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Adherence Analytics, Alerts & AI Routine' })
  ).toBeVisible();

  await roleSelector.getByRole('button', { name: 'Elderly View', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Hello, Margaret Vance/ })).toBeVisible();
});

test('owner invite is email-restricted and the invited family account receives a locked role', async ({
  browser,
}) => {
  const inviteeEmail = 'invited.family.e2e@example.test';
  const { context: ownerContext, page: ownerPage } = await newTestPage(browser);
  const wrongAccount = await newTestPage(browser);
  const invitedAccount = await newTestPage(browser);

  try {
    await signInWithGoogle(ownerPage, 'owner.invites.e2e@example.test', 'E2E Circle Owner');

    const roleSelector = ownerPage.getByRole('navigation', {
      name: 'Dashboard role selector',
    });
    await roleSelector.getByRole('button', { name: 'Family & AI', exact: true }).click();

    await expect(
      ownerPage.getByRole('heading', { name: 'Care Circle Team & Role-Based Access' })
    ).toBeVisible();

    const inviteForm = ownerPage
      .locator('form')
      .filter({ hasText: 'Create Single-Use Invite Code' });
    await inviteForm.locator('select').selectOption('family');
    await inviteForm.locator('input[type="email"]').fill(inviteeEmail);
    await inviteForm.getByRole('button', { name: 'Generate Invite Code' }).click();

    const inviteCodeLocator = ownerPage
      .locator('code')
      .filter({ hasText: /^CARE_[A-Z0-9]{10}$/ })
      .last();
    await expect(inviteCodeLocator).toBeVisible();
    const inviteCode = (await inviteCodeLocator.textContent())?.trim();
    expect(inviteCode).toMatch(/^CARE_[A-Z0-9]{10}$/);

    // An authenticated but non-matching Google account cannot redeem the invite.
    await signInWithGoogle(
      wrongAccount.page,
      'wrong.email.e2e@example.test',
      'Wrong E2E Account',
      `/?invite=${inviteCode}`
    );
    const wrongJoinDialog = wrongAccount.page.getByRole('dialog', {
      name: 'Join Shared Care Circle',
    });
    await expect(wrongJoinDialog).toBeVisible();
    await wrongJoinDialog.getByRole('button', { name: 'Join Care Circle' }).click();
    await expect(
      wrongJoinDialog.getByText(/Invite code not found or restricted to a different Google email address/)
    ).toBeVisible();

    // The intended Google account can redeem the same invite and receives only
    // the Family view; owner-only role selectors and invitation controls stay hidden.
    await signInWithGoogle(
      invitedAccount.page,
      inviteeEmail,
      'E2E Invited Family',
      `/?invite=${inviteCode}`
    );
    const joinDialog = invitedAccount.page.getByRole('dialog', {
      name: 'Join Shared Care Circle',
    });
    await expect(joinDialog).toBeVisible();
    await joinDialog.getByRole('button', { name: 'Join Care Circle' }).click();

    await expect(invitedAccount.page.getByText('Invited (family)', { exact: true })).toBeVisible();
    await expect(
      invitedAccount.page.getByRole('heading', {
        name: 'Adherence Analytics, Alerts & AI Routine',
      })
    ).toBeVisible();
    await expect(
      invitedAccount.page.getByRole('navigation', { name: 'Dashboard role selector' })
    ).toHaveCount(0);
    await expect(
      invitedAccount.page.getByRole('heading', { name: 'Create Single-Use Invite Code' })
    ).toHaveCount(0);
  } finally {
    await Promise.all([
      ownerContext.close(),
      wrongAccount.context.close(),
      invitedAccount.context.close(),
    ]);
  }
});

test('mobile owner can switch dashboard roles using the fixed bottom navigation', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  try {
    await signInWithGoogle(page, 'mobile.owner.e2e@example.test', 'Mobile E2E Owner');

    const mobileNav = page.getByRole('navigation', {
      name: 'Mobile dashboard navigation',
    });
    await expect(mobileNav).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Dashboard role selector' })
    ).toHaveCount(0);

    await expect(mobileNav.getByRole('button', { name: 'Elderly' })).toBeVisible();
    await expect(mobileNav.getByRole('button', { name: 'Caretaker' })).toBeVisible();
    await expect(mobileNav.getByRole('button', { name: 'Family & AI' })).toBeVisible();
    await expect(mobileNav.getByRole('button', { name: 'SOS Demo' })).toBeVisible();

    await mobileNav.getByRole('button', { name: 'Caretaker' }).click();
    await expect(
      page.getByRole('heading', { name: 'Medication Schedule & Care Triage' })
    ).toBeVisible();

    await mobileNav.getByRole('button', { name: 'Family & AI' }).click();
    await expect(
      page.getByRole('heading', { name: 'Adherence Analytics, Alerts & AI Routine' })
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
