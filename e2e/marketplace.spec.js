import { test, expect } from '@playwright/test';
import path from 'path';

const ARTIFACT_DIR =
  process.env.SCREENSHOT_DIR ||
  'C:\\Users\\piyush\\.gemini\\antigravity\\brain\\e2e15445-a5fe-4740-936b-b7999b5f3296';

const attachZeroErrorGuards = (page) => {
  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });
  return { consoleErrors, pageErrors };
};

const assertImagesAndLayout = async (page) => {
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(500);
  const metrics = await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('img'));
    for (const img of imgs) {
      img.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 40));
    }
    window.scrollTo(0, 0);
    await Promise.all(
      imgs.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise((res) => {
          img.addEventListener('load', res, { once: true });
          img.addEventListener('error', res, { once: true });
          setTimeout(res, 4000);
        });
      })
    );
    const broken = imgs
      .filter((i) => !i.complete || i.naturalWidth === 0)
      .map((i) => i.getAttribute('src'));
    const bodyText = document.body.innerText || '';
    const hasDollar = /\$\s?\d/.test(bodyText);
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 2;
    const offending = overflow
      ? Array.from(document.querySelectorAll('*'))
          .filter((el) => el.getBoundingClientRect().right > window.innerWidth + 2)
          .slice(0, 6)
          .map((el) => `${el.tagName}.${String(el.className || '').slice(0, 60)} (right=${Math.round(el.getBoundingClientRect().right)}, inner=${window.innerWidth})`)
      : [];
    return { totalImgs: imgs.length, broken, hasDollar, overflow, offending };
  });

  expect(metrics.broken, `Broken images found: ${metrics.broken.join(', ')}`).toEqual([]);
  expect(metrics.hasDollar, 'Found "$" currency symbol in UI').toBe(false);
  expect(metrics.overflow, `Horizontal layout overflow detected: ${metrics.offending.join(' | ')}`).toBe(false);
};

test.describe('SmartService Marketplace & 4-Role E2E Suite', () => {
  test('Public marketplace pages render cleanly with zero errors across 360px, 768px, 1280px', async ({
    page,
  }) => {
    const { consoleErrors, pageErrors } = attachZeroErrorGuards(page);

    for (const width of [1280, 768, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await expect(page.getByText(/Home & Lifestyle Experts/i)).toBeVisible();
      await assertImagesAndLayout(page);

      await page.goto('/services');
      await expect(page.getByText(/Explore Verified Services/i)).toBeVisible();
      await assertImagesAndLayout(page);

      if (width === 360) {
        // Verify Filters Drawer opens cleanly at 360px and ServiceDetail shows mobile fixed bottom bar
        await page.getByRole('button', { name: /Filters/i }).click();
        await expect(page.getByText(/Filter Services/i)).toBeVisible();
        await page.getByRole('button', { name: /Close drawer/i }).click();
        await page.locator('a[href^="/services/"]').first().click();
        await expect(page.getByRole('button', { name: /^Book Now$/i })).toBeVisible();
        await assertImagesAndLayout(page);
      }

      await page.goto('/login');
      await expect(page.getByText(/Welcome Back/i)).toBeVisible();
      await assertImagesAndLayout(page);
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await assertImagesAndLayout(page);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'screen_home.png'), fullPage: false });

    await page.goto('/services');
    await expect(page.getByText(/Explore Verified Services/i)).toBeVisible();
    await assertImagesAndLayout(page);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'screen_services.png'), fullPage: false });

    // Open first service detail page
    await page.locator('a[href^="/services/"]').first().click();
    await expect(page.getByRole('button', { name: /Book Service Now/i })).toBeVisible();
    await assertImagesAndLayout(page);
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'screen_service_detail.png'), fullPage: false });

    // 404 Page
    await page.goto('/non-existent-route-check');
    await expect(page.getByText(/404/i)).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Full E2E: Customer registers & books -> Provider assigns staff -> Staff tracks & completes -> Customer tracks & rates -> Admin verifies', async ({
    browser,
  }) => {
    const uniqueEmail = `e2e.cust.${Date.now()}@example.com`;
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      geolocation: { latitude: 19.076, longitude: 72.8777 },
      permissions: ['geolocation'],
    });
    const page = await context.newPage();
    const { consoleErrors, pageErrors } = attachZeroErrorGuards(page);

    // 1. Customer Registers
    await page.goto('/register');
    await page.locator('#register-name').fill('Aarav Customer');
    await page.locator('#register-email').fill(uniqueEmail);
    await page.locator('#register-phone').fill('9876501234');
    await page.locator('#register-password').fill('Password123!');
    await page.locator('#register-confirmPassword').fill('Password123!');
    await page.locator('#register-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/customer/);

    // 2. Customer searches & books Doorstep Foam Car Wash
    await page.goto('/services?search=Doorstep%20Foam%20Car%20Wash');
    await expect(page.getByText('Doorstep Foam Car Wash & Interior Vacuum').first()).toBeVisible();
    await page.getByRole('button', { name: /Book Now/i }).first().click();

    // Wizard Step 1: Date & Time (pick first open slot, falling back to Find Next Available Slot)
    await expect(page.getByText(/Available Time Slots/i)).toBeVisible();
    let firstOpenSlot = page.locator('button:not([disabled])', { hasText: /^\d{2}:\d{2}$/ }).first();
    if ((await firstOpenSlot.count()) === 0) {
      await page.getByRole('button', { name: /Find Next Available Slot/i }).click();
      await page.waitForTimeout(400);
      firstOpenSlot = page.locator('button:not([disabled])', { hasText: /^\d{2}:\d{2}$/ }).first();
    }
    await firstOpenSlot.click();
    await page.getByRole('button', { name: /Continue to Address/i }).click();

    // Wizard Step 2: Address
    await page.locator('#booking-address').fill('42 Marine Drive, Churchgate');
    await page.locator('#booking-pincode').fill('400020');
    await page.getByRole('button', { name: /Continue to Notes/i }).click();

    // Wizard Step 3: Notes
    await page.locator('#booking-notes').fill('Call at gate');
    await page.getByRole('button', { name: /Review & Pay/i }).click();

    // Wizard Step 4: Confirm & Pay
    await page.getByRole('button', { name: /Confirm Booking/i }).click();
    await expect(page.getByText(/Booking Confirmed/i)).toBeVisible();
    const refText = await page.locator('h3', { hasText: /Ref #BK-/ }).innerText();
    const bookingNum = refText.replace('Ref #', '').trim();

    // Go to Customer Dashboard & screenshot
    await page.getByRole('button', { name: /View My Bookings/i }).click();
    await expect(page.locator('tr', { hasText: bookingNum })).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'screen_customer_dashboard.png') });

    // Logout customer
    await page.locator('#user-menu-button').click();
    await page.getByRole('button', { name: /Logout/i }).click();

    // 3. Provider Logs In & Assigns Staff
    await page.goto('/login');
    await page.locator('#login-email-input').fill('provider.automotive-carcare@smartservice.com');
    await page.locator('#login-password-input').fill('password123');
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/provider/);

    await expect(page.locator('tr', { hasText: bookingNum })).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'screen_provider_dashboard.png') });

    const bookingRow = page.locator('tr', { hasText: bookingNum });
    await bookingRow.getByRole('button', { name: /Assign Staff/i }).click();
    await page.getByRole('button', { name: /Auto-Assign Best Available Staff/i }).click();
    await expect(bookingRow.getByText(/Staff Assigned/i)).toBeVisible();
    const assignedRowText = await bookingRow.innerText();
    const demoRes = await page.request.get('http://127.0.0.1:5000/api/v1/auth/demo-accounts');
    const demoStaff = (await demoRes.json()).data?.staff || [];
    const matchedStaff = demoStaff.find((s) => assignedRowText.includes(s.name));
    const assignedStaffEmail = matchedStaff?.email || 'staff@smartservice.com';

    // Logout provider
    await page.locator('#user-menu-button').click();
    await page.getByRole('button', { name: /Logout/i }).click();

    // 4. Staff Logs In & Executes Workflow (Accept -> On the Way -> Start -> Complete)
    await page.goto('/login');
    await page.locator('#login-email-input').fill(assignedStaffEmail);
    await page.locator('#login-password-input').fill('password123');
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/staff/);

    const jobCard = page.locator('div', { hasText: bookingNum }).filter({ has: page.getByRole('button', { name: /Accept Job/i }) }).first();
    await expect(jobCard).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'screen_staff_dashboard.png') });

    await jobCard.getByRole('button', { name: /Accept Job/i }).click();
    await expect(page.getByRole('button', { name: /On the Way/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /On the Way/i }).first().click();

    // Check tracking page while live
    await page.getByRole('button', { name: /View Map/i }).first().click();
    await expect(page.getByText(/Track Booking/i)).toBeVisible();
    await expect(page.getByText(/Location is shared only during your active job/i)).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'screen_tracking.png') });

    // Return to Staff Dashboard and complete job
    await page.goto('/dashboard/staff');
    await page.getByRole('button', { name: /Start Job/i }).first().click();
    await page.getByRole('button', { name: /Mark Completed/i }).first().click();
    await page.locator('#completion-notes').fill('Interior and exterior foam wash finished!');
    await page.getByRole('button', { name: /Confirm Completion/i }).click();
    await expect(page.getByText(/Completed/i).first()).toBeVisible();

    // Logout staff
    await page.locator('#user-menu-button').click();
    await page.getByRole('button', { name: /Logout/i }).click();

    // 5. Customer Logs Back In, Views Tracking Timeline & Rates Service + Staff
    await page.goto('/login');
    await page.locator('#login-email-input').fill(uniqueEmail);
    await page.locator('#login-password-input').fill('Password123!');
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/customer/);

    const custRow = page.locator('tr', { hasText: bookingNum });
    await expect(custRow.getByText(/Completed/i)).toBeVisible();
    await custRow.getByRole('button', { name: /Rate/i }).click();
    await page.locator('#review-comment').fill('Super clean car wash and punctual technician!');
    await page.getByRole('button', { name: /Submit Rating/i }).click();
    await expect(page.getByText(/Rate Your Experience/i)).toBeHidden();

    // Logout customer
    await page.locator('#user-menu-button').click();
    await page.getByRole('button', { name: /Logout/i }).click();

    // 6. Admin Logs In & Sees Booking + Image Review Tab
    await page.goto('/login');
    await page.locator('#demo-admin-btn').click();
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/admin/);
    await expect(page.locator('tr', { hasText: bookingNum })).toBeVisible();
    await page.screenshot({ path: path.join(ARTIFACT_DIR, 'screen_admin_dashboard.png') });

    await page.getByRole('button', { name: /Image Review/i }).click();
    await expect(page.getByText(/Admin Service Image Review/i)).toBeVisible();
    await assertImagesAndLayout(page);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    await context.close();
  });
});
