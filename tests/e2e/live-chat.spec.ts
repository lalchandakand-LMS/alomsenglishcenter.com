import { expect, test } from '@playwright/test';

test('visitor sends a message, Admin replies in the inbox, and visitor receives the reply', async ({ browser, request }) => {
  // Each run starts against an isolated SQLite database created by Playwright's
  // local production-mode webServer. No production account or database is used.
  const installation = await request.post('/api/installer/complete', {
    data: {
      brandName: "Alom's English Center",
      adminEmail: 'e2e-admin@alomsenglishcenter.test',
      adminPassword: 'E2eSecurePassword!2026',
      adminPin: '492817',
      includeSampleCatalog: true,
    },
  });
  expect(installation.status()).toBe(201);
  const credentials = await installation.json() as { token: string; pinToken: string };
  expect(credentials.token).toBeTruthy();
  expect(credentials.pinToken).toBeTruthy();

  const visitorName = `AEC E2E Visitor ${Date.now()}`;
  const visitorMessage = 'I would like to know about beginner English classes.';
  const adminReply = 'Thank you for contacting Alom’s English Center. Our team can help you choose a beginner class.';

  const visitorContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const visitorPage = await visitorContext.newPage();
  await visitorPage.addInitScript(() => {
    localStorage.setItem('aec_lang', 'en');
  });

  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const adminPage = await adminContext.newPage();
  await adminPage.addInitScript(({ token, pinToken }) => {
    localStorage.setItem('aec_auth_token', token);
    localStorage.setItem('aec_lang', 'en');
    sessionStorage.setItem('aec_admin_pin_token', pinToken);
  }, credentials);

  try {
    // Visitor journey: open the real floating widget and create a conversation.
    await visitorPage.goto('/');
    const openChat = visitorPage.getByRole('button', { name: 'Open live chat' });
    await expect(openChat).toBeVisible();
    await openChat.click();
    await visitorPage.getByPlaceholder('Name (optional)').fill(visitorName);
    await visitorPage.getByPlaceholder('Email (optional)').fill('visitor-e2e@example.test');
    await visitorPage.getByPlaceholder('Write your message…').fill(visitorMessage);
    await visitorPage.getByRole('button', { name: 'Send' }).click();
    await expect(visitorPage.getByText(visitorMessage, { exact: true })).toBeVisible();

    // Admin journey: use the real authenticated Admin portal and Support inbox.
    await adminPage.goto('/admin-secret');
    await expect(adminPage.getByRole('button', { name: /Support Tickets/ }).first()).toBeVisible();
    await adminPage.getByRole('button', { name: /Support Tickets/ }).first().click();
    await adminPage.getByRole('button', { name: /Ticket Dashboard/ }).click();
    await expect(adminPage.getByRole('heading', { name: 'Website live chat inbox' })).toBeVisible();
    await expect(adminPage.getByText(/AI provider is not configured/)).toBeVisible();

    const visitorConversation = adminPage.getByRole('button', { name: new RegExp(visitorName) });
    await expect(visitorConversation).toBeVisible();
    await visitorConversation.click();
    const replyBox = adminPage.getByPlaceholder('Write a reply…');
    await expect(replyBox).toBeVisible();
    await replyBox.fill(adminReply);
    await adminPage.locator('form').filter({ has: replyBox }).locator('button[type="submit"]').click();
    await expect(adminPage.getByText(adminReply, { exact: true })).toBeVisible();

    // Visitor journey: reload the saved browser session and verify the Admin reply.
    await visitorPage.reload();
    await visitorPage.getByRole('button', { name: 'Open live chat' }).click();
    await expect(visitorPage.getByText(adminReply, { exact: true })).toBeVisible();

    // Closed conversations must be visibly closed and must not accept more input.
    await adminPage.getByLabel('Conversation status').selectOption('closed');
    await expect(adminPage.getByLabel('Conversation status')).toHaveValue('closed');
    await visitorPage.reload();
    await visitorPage.getByRole('button', { name: 'Open live chat' }).click();
    await expect(visitorPage.getByText('This conversation is closed.')).toBeVisible();
    await expect(visitorPage.getByPlaceholder('Write your message…')).toBeDisabled();
  } finally {
    await visitorContext.close();
    await adminContext.close();
  }
});
