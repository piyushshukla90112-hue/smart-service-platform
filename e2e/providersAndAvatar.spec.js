import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const SCRATCH_DIR =
  'C:\\Users\\piyush\\.gemini\\antigravity\\brain\\e2e15445-a5fe-4740-936b-b7999b5f3296\\scratch';

// Minimal valid RGB PNG generator (zero external dependencies)
const makeSolidPng = (width, height, r = 79, g = 70, b = 229) => {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type

  const rowLen = 1 + width * 3;
  const raw = Buffer.alloc(rowLen * height);
  for (let y = 0; y < height; y++) {
    const off = y * rowLen;
    raw[off] = 0;
    for (let x = 0; x < width; x++) {
      const p = off + 1 + x * 3;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
    }
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

test.describe('Providers Login Dropdown Parity & Avatar Bounds Verification', () => {
  test('All service-owning providers appear in Login dropdown, Luxe Salon sees & handles Ayurvedic booking, and tall/wide/square avatars stay inside circular containers', async ({
    page,
  }) => {
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Verify every provider shown on /services is selectable in Login dropdown
    const srvRes = await page.request.get('http://127.0.0.1:5000/api/v1/services?limit=100');
    expect(srvRes.ok()).toBe(true);
    const srvJson = await srvRes.json();
    const activeServices = srvJson.data?.services || [];
    const expectedProviders = new Map();
    for (const s of activeServices) {
      if (s.provider?._id && s.provider?.email) {
        expectedProviders.set(String(s.provider._id), {
          email: s.provider.email,
          businessName: s.providerProfile?.businessName || s.provider.name,
        });
      }
    }

    await page.goto('/login');
    await page.locator('#demo-provider-btn').click();
    const select = page.locator('#provider-category-select');
    await expect(select).toBeVisible();

    const optionTexts = await select.locator('option').allInnerTexts();
    for (const [, info] of expectedProviders.entries()) {
      const found = optionTexts.some((t) => t.includes(info.email));
      expect(found, `Provider ${info.businessName} (${info.email}) missing from Login dropdown`).toBe(true);
    }

    // 2. Verify selecting self-registered provider fills ONLY email, while demo fills email + password
    const realOpt = select.locator('option', { hasText: 'piyushshukla12@gmail.com' }).first();
    const realVal = await realOpt.getAttribute('value');
    await select.selectOption(realVal);
    await expect(page.locator('#login-email-input')).toHaveValue('piyushshukla12@gmail.com');
    await expect(page.locator('#login-password-input')).toHaveValue('');

    // 2b. Create a pending Cash booking for Ayurvedic Stress Relief Body Massage so Luxe Salon can Accept it in UI
    const ayurSrv = activeServices.find((s) => /Ayurvedic Stress Relief Body Massage/i.test(s.title));
    expect(ayurSrv).toBeDefined();
    const custLogin = await page.request.post('http://127.0.0.1:5000/api/v1/auth/login', {
      data: { email: 'customer@smartservice.com', password: 'password123' },
    });
    expect(custLogin.ok()).toBe(true);
    const custToken = (await custLogin.json()).data?.accessToken;
    const futureDate = new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0];
    const slotsRes = await page.request.get(
      `http://127.0.0.1:5000/api/v1/availability/service/${ayurSrv._id}/next-available-slot?startDate=${futureDate}`
    );
    const nextSlot = (await slotsRes.json()).data?.nextSlot;
    expect(nextSlot).toBeTruthy();

    const newBookingRes = await page.request.post('http://127.0.0.1:5000/api/v1/bookings', {
      headers: { Authorization: `Bearer ${custToken}` },
      data: {
        serviceId: ayurSrv._id,
        date: nextSlot.date,
        startTime: nextSlot.slot.startTime,
        customerNotes: 'Ayurvedic E2E accept check',
        serviceAddress: { addressLine: '10 Linking Road, Bandra', city: 'Mumbai', pincode: '400050' },
      },
    });
    expect(newBookingRes.ok()).toBe(true);
    const newBookingNum = (await newBookingRes.json()).data?.bookingNumber;
    expect(newBookingNum).toBeTruthy();

    // 3. Select Luxe Salon & Spa Sanctuary (Salon & Wellness) and log in
    const luxeOpt = select.locator('option', { hasText: 'provider.salon-wellness@smartservice.com' }).first();
    const luxeVal = await luxeOpt.getAttribute('value');
    expect(luxeVal).toBeTruthy();
    await select.selectOption(luxeVal);
    await expect(page.locator('#login-email-input')).toHaveValue('provider.salon-wellness@smartservice.com');
    await page.locator('#login-submit-btn').click();
    await expect(page).toHaveURL(/\/dashboard\/provider/);

    // Confirm existing Ayurvedic booking AND new pending Ayurvedic booking appear, then click Accept
    await expect(page.locator('tr', { hasText: 'BK-705737-264' })).toBeVisible();
    const pendingAyurRow = page.locator('tr', { hasText: newBookingNum });
    await expect(pendingAyurRow).toBeVisible();
    await pendingAyurRow.getByRole('button', { name: /Accept/i }).click();
    await expect(pendingAyurRow.getByText(/Confirmed/i)).toBeVisible();

    // 4. Test Tall (200x600), Wide (600x200), Square (300x300) Avatar Uploads + Circle Bounds Check
    fs.mkdirSync(SCRATCH_DIR, { recursive: true });
    const samples = [
      { name: 'avatar_tall.png', buf: makeSolidPng(200, 600, 16, 185, 129) },
      { name: 'avatar_wide.png', buf: makeSolidPng(600, 200, 245, 158, 11) },
      { name: 'avatar_square.png', buf: makeSolidPng(300, 300, 79, 70, 229) },
    ];

    await page.locator('#user-menu-button').click();
    await page.locator('#navbar-my-profile-btn').click();
    await expect(page.getByText('My Profile')).toBeVisible();

    for (const sample of samples) {
      const filePath = path.join(SCRATCH_DIR, sample.name);
      fs.writeFileSync(filePath, sample.buf);

      await page.locator('#avatar-file-input').setInputFiles(filePath);
      await expect(page.locator('#avatar-zoom-range')).toBeVisible();
      await page.locator('#avatar-save-btn').click();
      await expect(page.getByText(/Profile photo uploaded and updated/i)).toBeVisible();

      // Verify uploaded navbar avatar fits squarely within its fixed circular container without overflowing
      const navBounds = await page.evaluate(() => {
        const btn = document.getElementById('user-menu-button');
        const img = btn?.querySelector('img');
        const wrapper = img?.parentElement;
        if (!img || !wrapper) return null;
        const ir = img.getBoundingClientRect();
        const wr = wrapper.getBoundingClientRect();
        const style = window.getComputedStyle(wrapper);
        const imgStyle = window.getComputedStyle(img);
        return {
          overflow: style.overflow,
          borderRadius: style.borderRadius,
          objectFit: imgStyle.objectFit,
          wDiff: Math.abs(wr.width - wr.height),
          imgW: ir.width,
          imgH: ir.height,
          wrapW: wr.width,
          wrapH: wr.height,
        };
      });

      expect(navBounds, `Avatar img not rendered in navbar after uploading ${sample.name}`).not.toBeNull();
      expect(navBounds.overflow).toBe('hidden');
      expect(navBounds.objectFit).toBe('cover');
      expect(navBounds.wDiff).toBeLessThanOrEqual(1);
      expect(navBounds.imgW).toBeLessThanOrEqual(navBounds.wrapW + 1);
      expect(navBounds.imgH).toBeLessThanOrEqual(navBounds.wrapH + 1);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
