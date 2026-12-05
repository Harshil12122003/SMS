import { expect, test } from '@playwright/test';

test.describe('Authentication & Route Protection UI (Public & Unauthenticated)', () => {
  test('home page renders direct login screen', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();
  });

  test('login page renders email, password, and forgot password link', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Forgot password?' })).toBeVisible();
  });

  test('forgot-password and reset-password pages render properly', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: 'Reset password' })).toBeVisible();

    await page.goto('/reset-password');
    await expect(page.getByRole('heading', { name: 'Set new password' })).toBeVisible();
  });

  test('access-denied page displays 403 Unauthorized Access', async ({ page }) => {
    await page.goto('/access-denied');
    await expect(page.getByRole('heading', { name: 'Unauthorized Access' })).toBeVisible();
  });

  test('unauthenticated access to /platform, /mandal, and /karyakar redirects to /login', async ({
    page,
  }) => {
    for (const protectedRoute of ['/platform', '/mandal', '/karyakar']) {
      await page.goto(protectedRoute);
      await page.waitForURL('**/login**');
      await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    }
  });

  test('mobile viewport (390x844) renders / and /login without horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ['/', '/login']) {
      await page.goto(route);
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasOverflow).toBe(false);
    }
  });
});
