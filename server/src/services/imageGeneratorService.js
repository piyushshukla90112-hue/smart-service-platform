import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { uploadImageToCloudinaryOrLocal } from './cloudinaryService.js';
import { getCategoryFallbackImages } from '../../seed/serviceImages.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '../..');
const GENERATED_DIR = path.join(SERVER_ROOT, 'uploads', 'generated');

/**
 * Check image magic bytes to ensure buffer is a real JPEG, PNG, or WEBP file.
 */
export const detectImageExtension = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
};

/**
 * Check if a local /uploads/... URL points to a real, non-corrupted image file on disk.
 */
export const isValidLocalUploadUrl = (urlPath) => {
  if (!urlPath || typeof urlPath !== 'string' || !urlPath.startsWith('/uploads/')) {
    return false;
  }
  const relPath = urlPath.replace(/^\/+/, '');
  const fullPath = path.join(SERVER_ROOT, relPath);
  if (!fs.existsSync(fullPath)) return false;

  try {
    const stat = fs.statSync(fullPath);
    if (!stat.isFile() || stat.size < 1024) return false;
    const fd = fs.openSync(fullPath, 'r');
    const header = Buffer.alloc(16);
    fs.readSync(fd, header, 0, 16, 0);
    fs.closeSync(fd);
    return Boolean(detectImageExtension(header));
  } catch {
    return false;
  }
};

const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

const sanitizeSlug = (text = 'service') =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .slice(0, 48) || 'service';

const saveBufferLocallyOrCloud = async (buffer, filenameBase, folder = 'generated') => {
  const ext = detectImageExtension(buffer);
  if (!ext || buffer.length < 1024) {
    throw new Error('Downloaded payload is not a valid image');
  }

  ensureDir(GENERATED_DIR);
  const filename = `${filenameBase}.${ext}`;
  const fullPath = path.join(GENERATED_DIR, filename);
  fs.writeFileSync(fullPath, buffer);

  // If Cloudinary credentials are configured, upload there and return remote URL
  if (
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  ) {
    const cloudUrl = await uploadImageToCloudinaryOrLocal(fullPath, `smartservice/${folder}`);
    if (cloudUrl && cloudUrl.startsWith('http')) {
      return cloudUrl;
    }
  }

  return `/uploads/generated/${filename}`;
};

const fetchImageBuffer = async (url, options = {}) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 15000);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': 'SmartServiceImageBot/1.0',
        ...(options.headers || {}),
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/')) {
      throw new Error(`Non-image content-type: ${contentType}`);
    }
    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (!detectImageExtension(buf) || buf.length < 1024) {
      throw new Error('Invalid image magic bytes or empty image');
    }
    return buf;
  } finally {
    clearTimeout(timeout);
  }
};

const generateViaOpenAI = async ({ prompt, count, slugBase }) => {
  const apiKey = process.env.AI_IMAGE_API_KEY;
  const model = process.env.AI_IMAGE_MODEL || 'dall-e-3';
  if (!apiKey) return [];

  const urls = [];
  for (let i = 0; i < count; i++) {
    try {
      const res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          prompt: `${prompt} (angle ${i + 1}, realistic editorial photograph)`,
          n: 1,
          size: '1024x1024',
          response_format: 'b64_json',
        }),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const b64 = json.data?.[0]?.b64_json;
      if (!b64) continue;
      const buf = Buffer.from(b64, 'base64');
      const savedUrl = await saveBufferLocallyOrCloud(buf, `${slugBase}-openai-${Date.now()}-${i + 1}`);
      urls.push(savedUrl);
    } catch {
      // continue trying remaining variations
    }
  }
  return urls;
};

const generateViaHuggingFace = async ({ prompt, count, slugBase }) => {
  const apiKey = process.env.AI_IMAGE_API_KEY;
  const model = process.env.AI_IMAGE_MODEL || 'black-forest-labs/FLUX.1-schnell';
  if (!apiKey) return [];

  const urls = [];
  for (let i = 0; i < count; i++) {
    try {
      const res = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inputs: `${prompt}, photo variation ${i + 1}`,
        }),
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (!detectImageExtension(buf)) continue;
      const savedUrl = await saveBufferLocallyOrCloud(buf, `${slugBase}-hf-${Date.now()}-${i + 1}`);
      urls.push(savedUrl);
    } catch {
      // ignore single failure
    }
  }
  return urls;
};

const generateViaPollinations = async ({ prompt, count, slugBase }) => {
  const model = process.env.AI_IMAGE_MODEL || 'flux';
  const urls = [];
  for (let i = 0; i < count; i++) {
    const seed = Math.floor(1000 + Math.random() * 90000);
    const encodedPrompt = encodeURIComponent(`${prompt}, professional photography angle ${i + 1}`);
    const remoteUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=900&height=675&seed=${seed}&model=${encodeURIComponent(model)}&nologo=true`;
    try {
      const buf = await fetchImageBuffer(remoteUrl, { timeoutMs: 12000 });
      const savedUrl = await saveBufferLocallyOrCloud(buf, `${slugBase}-ai-${Date.now()}-${i + 1}`);
      urls.push(savedUrl);
    } catch {
      // Pollinations may rate-limit or 503; caller falls back cleanly
    }
  }
  return urls;
};

const searchOpenverseAndDownload = async ({ title, categoryName, count, slugBase }) => {
  const query = `${title} ${categoryName || ''}`.trim();
  const api = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}&page_size=12`;
  const urls = [];
  try {
    const res = await fetch(api, { headers: { 'User-Agent': 'SmartServiceImageBot/1.0' } });
    if (!res.ok) return [];
    const json = await res.json();
    for (const item of json.results || []) {
      if (urls.length >= count) break;
      if (!item.url || !item.url.startsWith('http')) continue;
      try {
        const buf = await fetchImageBuffer(item.url, { timeoutMs: 8000 });
        const savedUrl = await saveBufferLocallyOrCloud(
          buf,
          `${slugBase}-stock-${Date.now()}-${urls.length + 1}`
        );
        urls.push(savedUrl);
      } catch {
        // skip unreachable or invalid candidates
      }
    }
  } catch {
    // ignore network failure
  }
  return urls;
};

/**
 * Generates or fetches 4 distinct images tailored to a service's title, description, and category.
 * Persists all generated images locally in /uploads/generated/ (or Cloudinary) so links never break.
 * Pads any shortfall strictly with category-matched placeholders (never random photos).
 */
export const generateServiceImagesFromMeta = async ({
  title,
  description = '',
  categoryName = '',
  categorySlug = '',
  prompt = '',
  count = 4,
}) => {
  const provider = (process.env.AI_IMAGE_PROVIDER || 'auto').toLowerCase();
  const slugBase = sanitizeSlug(title || categoryName || 'service');
  const fullPrompt =
    prompt?.trim() ||
    `${title}${categoryName ? ` (${categoryName})` : ''}${description ? ` - ${description.slice(0, 140)}` : ''}, crisp realistic professional service photograph, bright natural lighting`;

  let generatedUrls = [];

  if (provider === 'openai' || (provider === 'auto' && process.env.AI_IMAGE_API_KEY && (process.env.AI_IMAGE_MODEL || '').includes('dall-e'))) {
    generatedUrls = await generateViaOpenAI({ prompt: fullPrompt, count, slugBase });
  } else if (provider === 'huggingface' && process.env.AI_IMAGE_API_KEY) {
    generatedUrls = await generateViaHuggingFace({ prompt: fullPrompt, count, slugBase });
  }

  if (generatedUrls.length < count && (provider === 'pollinations' || provider === 'auto')) {
    const pollUrls = await generateViaPollinations({
      prompt: fullPrompt,
      count: count - generatedUrls.length,
      slugBase,
    });
    generatedUrls.push(...pollUrls);
  }

  if (generatedUrls.length < count && (provider === 'openverse' || provider === 'auto')) {
    const stockUrls = await searchOpenverseAndDownload({
      title,
      categoryName,
      count: count - generatedUrls.length,
      slugBase,
    });
    generatedUrls.push(...stockUrls);
  }

  const usedAI = generatedUrls.length > 0;
  let isFallback = false;

  // Pad strictly with category-matched local placeholders if external providers were offline/unavailable
  if (generatedUrls.length < count) {
    isFallback = true;
    const categoryPlaceholders = getCategoryFallbackImages(categorySlug, categoryName, title);
    for (const placeholderUrl of categoryPlaceholders) {
      if (generatedUrls.length >= count) break;
      if (!generatedUrls.includes(placeholderUrl)) {
        generatedUrls.push(placeholderUrl);
      }
    }
  }

  return {
    imageUrls: generatedUrls.slice(0, count),
    prompt: fullPrompt,
    provider,
    model: process.env.AI_IMAGE_MODEL || 'flux',
    usedAI,
    isFallback,
  };
};
