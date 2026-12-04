import { test, expect } from '@playwright/test';

test.describe('Staff Management, Cascading Login & Visit Workflow E2E', () => {
  test('Every category provider has >=3 staff, two providers add/remove/block-active/assign staff, staff executes Accept->OnTheWay->Start->Complete via cascading login, all dashboards update cleanly', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Verify every provider across every category has >= 3 active staff via API
    const demoRes = await page.request.get('http://127.0.0.1:5000/api/v1/auth/demo-accounts');
    expect(demoRes.ok()).toBe(true);
    const demoData = (await demoRes.json()).data;
    const minStaff = demoData.staffMin || 3;
    expect(minStaff).toBe(3);

    const staffByProvider = new Map();
    for (const s of demoData.staff || []) {
      const pid = String(s.employerProvider || '');
      staffByProvider.set(pid, (staffByProvider.get(pid) || 0) + 1);
    }
    for (const p of demoData.providers || []) {
      const cnt = staffByProvider.get(String(p.userId)) || 0;
      expect(cnt, `Provider ${p.businessName} (${p.categoryName}) has only ${cnt} staff`).toBeGreaterThanOrEqual(minStaff);
    }

    // Create a clean Cash booking for Provider #2 (Plumbing & Repairs) so we can test active-job delete block + visit workflow
    const srvRes = await page.request.get('http://127.0.0.1:5000/api/v1/services?limit=100');
    const services = (await srvRes.json()).data?.services || [];
    const plumbSrv = services.find((s) => s.category?.slug === 'plumbing-repairs');
    expect(plumbSrv).toBeDefined();

    const demoCustomerEmail = demoData.customers?.[0]?.email || 'customer@smartservice.com';
    const custLogin = await page.request.post('http://127.0.0.1:5000/api/v1/auth/login', {
      data: { email: demoCustomerEmail, password: 'password123' },
    });
    const custToken = (await custLogin.json()).data?.accessToken;
    const startDate = new Date(Date.now() + 4 * 86400000).toISOString().split('T')[0];
    const slotRes = await page.request.get(
      `http://127.0.0.1:5000/api/v1/availability/service/${plumbSrv._id}/next-available-slot?startDate=${startDate}`
    );
    const nextSlot = (await slotRes.json()).data?.nextSlot;
    expect(nextSlot).toBeTruthy();

    const bkRes = await page.request.post('http://127.0.0.1:5000/api/v1/bookings', {
      headers: { Authorization: `Bearer ${custToken}` },
      data: {
        serviceId: plumbSrv._id,
        date: nextSlot.date,
        startTime: nextSlot.slot.startTime,
        customerNotes: 'Verify staff workflow & removal guard',
        serviceAddress: { addressLine: '88 MG Road, Camp', city: 'Pune', pincode: '411001' },
      },
    });
    expect(bkRes.ok()).toBe(true);
    const bookingNum = (await bkRes.json()).data?.bookingNumber;
    expect(bookingNum).toBeTruthy();

    // 2A. Provider 1 (Salon & Wellness) adds one staff member & removes them (unassigned -> succeeds)
    await page.goto('/login');
    await page.locator('#demo-provider-btn').click();
    const provSelect = page.locator('#provider-category-select');
    const luxeVal = await provSelect.locator('option', { hasText: 'provider.salon-wellness@smartservice.com' }).first().getAttribute('value');
    await provSelect.selectOption(luxeVal);
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/provider/);

    await page.getByRole('button', { name: /Staff Team/i }).click();
    const addedSalonEmail = `e2e.salon.${Date.now()}@smartservice.com`;
    await page.locator('#open-add-staff-btn').click();
    await page.locator('#add-staff-name').fill('Neha Salon Expert');
    await page.locator('#add-staff-email').fill(addedSalonEmail);
    await page.locator('#add-staff-phone').fill('9876511122');
    await page.locator('#add-staff-skills').fill('Bridal Makeup, Hair Spa');
    await page.locator('#create-staff-submit-btn').click();
    const salonStaffCard = page.locator('div').filter({ hasText: addedSalonEmail }).filter({ has: page.getByRole('button', { name: /Remove Neha Salon Expert/i }) }).first();
    await expect(salonStaffCard).toBeVisible();

    // Remove the newly added unassigned staff member cleanly with confirmation modal
    await salonStaffCard.getByRole('button', { name: 'Remove Neha Salon Expert' }).click();
    await page.locator('#confirm-remove-staff-btn').click();
    await expect(salonStaffCard).toBeHidden();

    // Logout Provider 1
    await page.locator('#user-menu-button').click();
    await page.getByRole('button', { name: /Logout/i }).click();

    // 2B. Provider 2 (Plumbing) adds staff, creates another temp staff to test delete, assigns staff to booking, and verifies removing active-job staff is BLOCKED
    await page.goto('/login');
    await page.locator('#demo-provider-btn').click();
    const plumbVal = await provSelect.locator('option', { hasText: 'provider.plumbing-repairs@smartservice.com' }).first().getAttribute('value');
    await provSelect.selectOption(plumbVal);
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/provider/);

    await page.getByRole('button', { name: /Staff Team/i }).click();
    const plumbStaffEmail = `e2e.plumb.${Date.now()}@smartservice.com`;
    await page.locator('#open-add-staff-btn').click();
    await page.locator('#add-staff-name').fill('Vikram Pipe Pro');
    await page.locator('#add-staff-email').fill(plumbStaffEmail);
    await page.locator('#add-staff-phone').fill('9876522233');
    await page.locator('#add-staff-skills').fill('Leak Repair, Hydro-Jet');
    await page.locator('#create-staff-submit-btn').click();
    const plumbStaffCard = page.locator('div').filter({ hasText: plumbStaffEmail }).filter({ has: page.getByRole('button', { name: /Remove Vikram Pipe Pro/i }) }).first();
    await expect(plumbStaffCard).toBeVisible();

    // Switch to Bookings & Dispatch -> Accept -> Assign Vikram Pipe Pro
    await page.getByRole('button', { name: /Bookings & Dispatch/i }).click();
    const bkRow = page.locator('tr', { hasText: bookingNum });
    await expect(bkRow).toBeVisible();
    await bkRow.getByRole('button', { name: /Accept/i }).click();
    await bkRow.getByRole('button', { name: /Assign Staff/i }).click();
    await page.locator('button', { hasText: 'Vikram Pipe Pro' }).first().click();
    await page.getByRole('button', { name: /Assign Selected Staff/i }).click();
    await expect(bkRow.getByText('Vikram Pipe Pro')).toBeVisible();

    // Attempt to remove Vikram Pipe Pro while he has an active job -> BLOCKED with clear message
    await page.getByRole('button', { name: /Staff Team/i }).click();
    await plumbStaffCard.getByRole('button', { name: 'Remove Vikram Pipe Pro' }).click();
    await page.locator('#confirm-remove-staff-btn').click();
    await expect(page.getByText(/Please reassign their booking first/i).first()).toBeVisible();
    await expect(plumbStaffCard).toBeVisible();

    // Logout Provider 2
    await page.locator('#user-menu-button').click();
    await page.getByRole('button', { name: /Logout/i }).click();

    // 3. Login via Staff Cascading Dropdowns (Category -> Provider -> Staff) & Execute Visit Flow
    await page.goto('/login');
    await page.locator('#demo-staff-btn').click();
    await page.locator('#staff-category-select').selectOption('plumbing-repairs');
    await page.locator('#staff-member-select').selectOption(plumbStaffEmail);
    await expect(page.locator('#login-email-input')).toHaveValue(plumbStaffEmail);
    await page.locator('#login-password-input').fill('password123');
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/staff/);

    const jobCard = page.locator('div', { hasText: bookingNum }).filter({ has: page.getByRole('button', { name: /Accept Job/i }) }).first();
    await expect(jobCard).toBeVisible();
    await expect(jobCard.getByText(/88 MG Road, Camp/)).toBeVisible();

    await jobCard.getByRole('button', { name: /Accept Job/i }).click();
    await expect(page.getByRole('button', { name: /On the Way/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /On the Way/i }).first().click();
    await expect(page.getByRole('button', { name: /Start Job/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Start Job/i }).first().click();
    await expect(page.getByRole('button', { name: /Mark Completed/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Mark Completed/i }).first().click();
    await page.locator('#completion-notes').fill('Pipe sealed and pressure tested cleanly.');
    await page.getByRole('button', { name: /Confirm Completion/i }).click();
    await expect(page.getByText(/Completed/i).first()).toBeVisible();

    // Logout Staff -> Verify Customer sees Staff Name, Phone & Completed Status
    await page.locator('#user-menu-button').click();
    await page.getByRole('button', { name: /Logout/i }).click();
    await page.goto('/login');
    await page.locator('#demo-customer-btn').click();
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/customer/);

    const custRow = page.locator('tr', { hasText: bookingNum });
    await expect(custRow.getByText('Vikram Pipe Pro')).toBeVisible();
    await expect(custRow.getByText(/\+91 9876522233/)).toBeVisible();
    await expect(custRow.getByText(/Completed/i)).toBeVisible();

    // Logout Customer -> Verify Admin sees Booking & Staff Details
    await page.locator('#user-menu-button').click();
    await page.getByRole('button', { name: /Logout/i }).click();
    await page.goto('/login');
    await page.locator('#demo-admin-btn').click();
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/admin/);
    const adminRow = page.locator('tr', { hasText: bookingNum });
    await expect(adminRow).toBeVisible();
    await expect(adminRow.getByText(/Completed/i)).toBeVisible();

    // Now that Vikram Pipe Pro's job is completed, clean up temp staff via Provider 2 so roster stays tidy
    await page.locator('#user-menu-button').click();
    await page.getByRole('button', { name: /Logout/i }).click();
    await page.goto('/login');
    await page.locator('#demo-provider-btn').click();
    await provSelect.selectOption(plumbVal);
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/provider/);
    await page.getByRole('button', { name: /Staff Team/i }).click();
    await plumbStaffCard.getByRole('button', { name: 'Remove Vikram Pipe Pro' }).click();
    await page.locator('#confirm-remove-staff-btn').click();
    await expect(plumbStaffCard).toBeHidden();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
