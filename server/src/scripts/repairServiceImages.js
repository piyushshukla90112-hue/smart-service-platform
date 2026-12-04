import dotenv from 'dotenv';
dotenv.config();

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { connectDB, closeDB } from '../config/db.js';
import { Category } from '../models/Category.js';
import { Service } from '../models/Service.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import {
  SERVICE_IMAGE_MAP,
  CATEGORY_BANNER_MAP,
  CATEGORY_IMAGE_POOLS,
  getCategoryFallbackImages,
} from '../../seed/serviceImages.js';
import {
  generateServiceImagesFromMeta,
  isValidLocalUploadUrl,
} from '../services/imageGeneratorService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '../..');

const getLocalFileHash = (urlPath) => {
  if (!isValidLocalUploadUrl(urlPath)) return null;
  const fullPath = path.join(SERVER_ROOT, urlPath.replace(/^\/+/, ''));
  return crypto.createHash('sha256').update(fs.readFileSync(fullPath)).digest('hex');
};

const sanitizeSlug = (text = 'service') =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .slice(0, 40) || 'service';

const materializeUniqueCopy = (sourceUploadUrl, targetSlug, index) => {
  const srcFull = path.join(SERVER_ROOT, sourceUploadUrl.replace(/^\/+/, ''));
  const ext = path.extname(srcFull) || '.jpg';
  const genDir = path.join(SERVER_ROOT, 'uploads', 'generated');
  if (!fs.existsSync(genDir)) fs.mkdirSync(genDir, { recursive: true });
  const filename = `${targetSlug}-migrated-${index}${ext}`;
  const destFull = path.join(genDir, filename);
  fs.copyFileSync(srcFull, destFull);
  return `/uploads/generated/${filename}`;
};

const run = async () => {
  const isApply = process.argv.includes('--apply');
  console.log(`\n============================================================`);
  console.log(`🛠️  SERVICE & PROVIDER IMAGE MIGRATION (${isApply ? 'APPLY MODE' : 'DRY-RUN MODE'})`);
  console.log(`============================================================\n`);

  try {
    await connectDB();

    const categories = await Category.find({});
    const services = await Service.find({}).populate('category', 'name slug').populate('provider', 'name email');
    const profiles = await ProviderProfile.find({}).populate('user', 'name email').populate('categories', 'name slug').populate('category', 'name slug');

    const reportRows = [];
    let categoryChanges = 0;
    let serviceChanges = 0;
    let profileChanges = 0;

    // 1. Categories
    for (const cat of categories) {
      const mapped = CATEGORY_BANNER_MAP[cat.slug];
      let needsUpdate = false;
      const nextBanners = {
        image: cat.image,
        coverImage: cat.coverImage,
        heroBanner: cat.heroBanner,
      };

      if (mapped) {
        if (
          cat.image !== mapped.image ||
          cat.coverImage !== mapped.coverImage ||
          cat.heroBanner !== mapped.heroBanner
        ) {
          needsUpdate = true;
          nextBanners.image = mapped.image;
          nextBanners.coverImage = mapped.coverImage;
          nextBanners.heroBanner = mapped.heroBanner;
        }
      } else {
        if (!isValidLocalUploadUrl(cat.image)) {
          const fallback = getCategoryFallbackImages(cat.slug, cat.name, cat.name);
          needsUpdate = true;
          nextBanners.image = fallback[0];
          nextBanners.coverImage = fallback[1] || fallback[0];
          nextBanners.heroBanner = fallback[2] || fallback[0];
        }
      }

      if (needsUpdate) {
        categoryChanges++;
        console.log(`[CATEGORY] "${cat.name}" (${cat.slug}) -> update local cover/banner images`);
        if (isApply) {
          cat.image = nextBanners.image;
          cat.coverImage = nextBanners.coverImage;
          cat.heroBanner = nextBanners.heroBanner;
          await cat.save();
        }
      }
    }

    // Track URLs already claimed by other categories so custom categories never collide
    const claimedUrlsByCat = new Map();
    for (const [, urls] of Object.entries(SERVICE_IMAGE_MAP)) {
      const catSlug = urls[0].split('/')[3]; // /uploads/seed/<catSlug>/...
      if (!claimedUrlsByCat.has(catSlug)) claimedUrlsByCat.set(catSlug, new Set());
      urls.forEach((u) => claimedUrlsByCat.get(catSlug).add(u));
    }

    // 2. Services
    for (const srv of services) {
      const catSlug = srv.category?.slug || 'uncategorized';
      const catName = srv.category?.name || '';
      const mapped = SERVICE_IMAGE_MAP[srv.slug];

      let nextImages = [];
      let action = 'OK';

      if (mapped) {
        const same =
          Array.isArray(srv.images) &&
          srv.images.length === mapped.length &&
          srv.images.every((u, idx) => u === mapped[idx]);
        if (!same) {
          nextImages = [...mapped];
          action = `Map to ${mapped.length} verified /uploads/seed/${catSlug}/ files`;
        }
      } else {
        // Provider-registered or custom service: preserve valid unique local uploads first
        const kept = [];
        const seenHashes = new Set();
        const dropped = [];

        for (const imgUrl of srv.images || []) {
          const hash = getLocalFileHash(imgUrl);
          if (hash && !seenHashes.has(hash)) {
            seenHashes.add(hash);
            kept.push(imgUrl);
          } else {
            dropped.push(imgUrl);
          }
        }

        if (kept.length >= 4 && dropped.length === 0) {
          action = 'OK (valid custom uploads)';
        } else {
          nextImages = [...kept];
          const needed = 4 - nextImages.length;

          if (isApply) {
            const gen = await generateServiceImagesFromMeta({
              title: srv.title,
              description: srv.description || '',
              categoryName: catName,
              categorySlug: catSlug,
              count: needed,
            });
            for (let i = 0; i < gen.imageUrls.length && nextImages.length < 4; i++) {
              let candidate = gen.imageUrls[i];
              // Avoid cross-category sharing if this service belongs to a different category slug
              const otherCatOwnsIt = [...claimedUrlsByCat.entries()].some(
                ([ownerCat, set]) => ownerCat !== catSlug && set.has(candidate)
              );
              if (otherCatOwnsIt && isValidLocalUploadUrl(candidate)) {
                candidate = materializeUniqueCopy(candidate, sanitizeSlug(srv.title), i + 1);
              }
              if (!nextImages.includes(candidate)) {
                nextImages.push(candidate);
              }
            }
          } else {
            const fallback = getCategoryFallbackImages(catSlug, catName, srv.title);
            for (let i = 0; i < fallback.length && nextImages.length < 4; i++) {
              nextImages.push(`/uploads/generated/${sanitizeSlug(srv.title)}-ai-${i + 1}.jpg (from title/category)`);
            }
          }

          action = `Keep ${kept.length} valid upload(s), drop ${dropped.length} invalid/dup, add ${needed} title-matched image(s)`;
        }
      }

      if (nextImages.length > 0) {
        serviceChanges++;
        reportRows.push({
          Title: srv.title.slice(0, 36),
          Category: (catName || catSlug).slice(0, 22),
          Before: (srv.images || []).length,
          After: nextImages.length,
          Action: action,
        });

        if (isApply) {
          srv.images = nextImages;
          srv.gallery = nextImages.map((url, idx) => ({
            url,
            caption: `${srv.title} - Showcase ${idx + 1}`,
          }));
          srv.beforeAfter = {
            beforeUrl: nextImages[1] || nextImages[0],
            afterUrl: nextImages[0],
            description: `Verified showcase for ${srv.title}.`,
          };
          await srv.save();
        }
      } else {
        reportRows.push({
          Title: srv.title.slice(0, 36),
          Category: (catName || catSlug).slice(0, 22),
          Before: (srv.images || []).length,
          After: (srv.images || []).length,
          Action: 'Already valid',
        });
      }
    }

    // 3. Self-registered Provider Profiles
    for (const prof of profiles) {
      const catObj = prof.category || (prof.categories && prof.categories[0]);
      const catSlug = catObj?.slug || '';
      const catName = catObj?.name || '';
      const existingCatImgs = Array.isArray(prof.categoryImages) ? prof.categoryImages : [];

      const validCatImgs = existingCatImgs.filter(
        (u) => isValidLocalUploadUrl(u) || (typeof u === 'string' && u.startsWith('http'))
      );

      let needsProfileFix = false;
      let nextCatImgs = [...validCatImgs];
      let nextProfileImg = prof.profileImage;

      if (validCatImgs.length === 0) {
        needsProfileFix = true;
        if (CATEGORY_IMAGE_POOLS[catSlug]) {
          nextCatImgs = CATEGORY_IMAGE_POOLS[catSlug].slice(0, 5);
        } else if (isApply) {
          const gen = await generateServiceImagesFromMeta({
            title: prof.businessName || prof.user?.name || 'Service Provider',
            description: prof.bio || '',
            categoryName: catName,
            categorySlug: catSlug,
            count: 4,
          });
          nextCatImgs = gen.imageUrls;
        } else {
          nextCatImgs = getCategoryFallbackImages(catSlug, catName, prof.businessName);
        }
      }

      if (nextProfileImg && nextProfileImg.startsWith('/uploads/') && !isValidLocalUploadUrl(nextProfileImg)) {
        needsProfileFix = true;
        nextProfileImg = nextCatImgs[0] || '';
      }

      if (needsProfileFix) {
        profileChanges++;
        console.log(
          `[PROVIDER PROFILE] "${prof.businessName}" (${prof.user?.email}) -> repair categoryImages (${existingCatImgs.length} -> ${nextCatImgs.length})`
        );
        if (isApply) {
          prof.categoryImages = nextCatImgs;
          if (nextProfileImg) prof.profileImage = nextProfileImg;
          await prof.save();
        }
      }
    }

    console.log('\n📋 SERVICE IMAGE MIGRATION REPORT:');
    console.table(reportRows);

    console.log(`------------------------------------------------------------`);
    console.log(`Categories to update:        ${categoryChanges}`);
    console.log(`Services to update:          ${serviceChanges} / ${services.length}`);
    console.log(`ProviderProfiles to update:  ${profileChanges} / ${profiles.length}`);
    console.log(`------------------------------------------------------------`);

    if (!isApply) {
      console.log(`\n💡 Dry-run complete. No DB records were modified.`);
      console.log(`   Run with --apply after confirmation:\n   node src/scripts/repairServiceImages.js --apply\n`);
    } else {
      console.log(`\n✅ MIGRATION APPLIED SUCCESSFULLY!\n`);
    }
  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
};

run();
