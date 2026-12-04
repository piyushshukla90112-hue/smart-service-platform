import dotenv from 'dotenv';
dotenv.config();

import path from 'path';
import http from 'http';
import crypto from 'crypto';
import express from 'express';
import { connectDB, closeDB } from '../config/db.js';
import { Service } from '../models/Service.js';
import '../models/Category.js';

const checkMagicBytes = (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true; // JPEG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true; // PNG
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return true; // WEBP
  }
  return false;
};

const runCheckImages = async () => {
  const problems = [];
  let server = null;

  try {
    await connectDB();

    // Spin up an ephemeral static server for /uploads so local URLs are verified over real HTTP 200
    const staticApp = express();
    staticApp.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));
    server = http.createServer(staticApp);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const localBase = `http://127.0.0.1:${port}`;

    const services = await Service.find({ isActive: { $ne: false } })
      .populate('category', 'name slug')
      .lean();

    console.log(`\n🔍 Checking images for ${services.length} active services...\n`);

    const urlToCategories = new Map();
    const hashToCategories = new Map();
    const urlCheckCache = new Map();

    const checkUrl = async (imgUrl) => {
      if (urlCheckCache.has(imgUrl)) return urlCheckCache.get(imgUrl);

      let result = { ok: false, status: 0, contentType: '', hash: null, error: '' };
      try {
        const targetUrl = imgUrl.startsWith('/uploads/') ? `${localBase}${imgUrl}` : imgUrl;
        if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
          result.error = `Unsupported image URL format: "${imgUrl}"`;
          urlCheckCache.set(imgUrl, result);
          return result;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 12000);
        const res = await fetch(targetUrl, { signal: controller.signal });
        clearTimeout(timer);

        result.status = res.status;
        result.contentType = (res.headers.get('content-type') || '').toLowerCase();

        if (res.status !== 200) {
          result.error = `HTTP ${res.status}`;
        } else if (!result.contentType.startsWith('image/')) {
          result.error = `Invalid content-type "${result.contentType}"`;
        } else {
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 1024 || !checkMagicBytes(buf)) {
            result.error = `Corrupted or non-image binary payload (${buf.length} bytes)`;
          } else {
            result.ok = true;
            result.hash = crypto.createHash('sha256').update(buf).digest('hex');
          }
        }
      } catch (err) {
        result.error = err.message || 'Fetch error';
      }

      urlCheckCache.set(imgUrl, result);
      return result;
    };

    const tableRows = [];

    for (const srv of services) {
      const catSlug = srv.category?.slug || 'uncategorized';
      const catName = srv.category?.name || 'Uncategorized';
      const imgs = Array.isArray(srv.images) ? srv.images : [];

      if (imgs.length < 4) {
        problems.push(
          `[COUNT < 4] "${srv.title}" (${catName}) has only ${imgs.length} image(s); at least 4 required.`
        );
      }

      const uniqueInService = new Set(imgs);
      if (uniqueInService.size !== imgs.length) {
        problems.push(
          `[DUPLICATE IN SERVICE] "${srv.title}" (${catName}) contains duplicate image URLs.`
        );
      }

      let validCount = 0;
      for (const imgUrl of imgs) {
        if (!urlToCategories.has(imgUrl)) urlToCategories.set(imgUrl, new Set());
        urlToCategories.get(imgUrl).add(catSlug);

        const check = await checkUrl(imgUrl);
        if (!check.ok) {
          problems.push(
            `[BROKEN IMAGE] "${srv.title}" (${catName}) -> ${imgUrl} (${check.error})`
          );
        } else {
          validCount++;
          if (check.hash) {
            if (!hashToCategories.has(check.hash)) hashToCategories.set(check.hash, new Set());
            hashToCategories.get(check.hash).add(catSlug);
          }
        }
      }

      tableRows.push({
        Service: srv.title.slice(0, 42),
        Category: catName.slice(0, 26),
        Total: imgs.length,
        Verified: validCount,
        Status: imgs.length >= 4 && validCount === imgs.length ? 'OK' : 'FAIL',
      });
    }

    // Check cross-category URL sharing
    for (const [imgUrl, catSet] of urlToCategories.entries()) {
      if (catSet.size > 1) {
        problems.push(
          `[CROSS-CATEGORY URL] ${imgUrl} is shared across categories: ${[...catSet].join(', ')}`
        );
      }
    }

    // Check cross-category identical file content (SHA-256)
    for (const [hash, catSet] of hashToCategories.entries()) {
      if (catSet.size > 1) {
        problems.push(
          `[CROSS-CATEGORY CONTENT] Identical image content (${hash.slice(0, 12)}...) shared across categories: ${[...catSet].join(', ')}`
        );
      }
    }

    console.table(tableRows);

    if (problems.length > 0) {
      console.error(`\n❌ IMAGE VALIDATION FAILED WITH ${problems.length} PROBLEM(S):\n`);
      problems.forEach((p, idx) => console.error(`  ${idx + 1}. ${p}`));
      console.error('');
      process.exitCode = 1;
    } else {
      console.log(
        `\n✅ ALL ${services.length} SERVICES PASSED IMAGE VALIDATION (HTTP 200, image/* content-type, >= 4 images, zero cross-category sharing).\n`
      );
    }
  } catch (err) {
    console.error('❌ check:images crashed:', err);
    process.exitCode = 1;
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closeDB();
  }
};

runCheckImages();
