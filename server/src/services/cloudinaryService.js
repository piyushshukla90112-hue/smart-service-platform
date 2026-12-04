import fs from 'fs';
import path from 'path';

/**
 * Helper to handle file upload: uses Cloudinary if env credentials exist,
 * otherwise falls back to local /uploads directory URL.
 * Never throws on missing Cloudinary credentials.
 */
export const uploadImageToCloudinaryOrLocal = async (fileOrPath, folder = 'smartservice') => {
  try {
    if (!fileOrPath) return '';

    // If fileOrPath is already an HTTP URL, return as is
    if (typeof fileOrPath === 'string' && (fileOrPath.startsWith('http://') || fileOrPath.startsWith('https://') || fileOrPath.startsWith('/uploads/'))) {
      return fileOrPath;
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    const filePath = typeof fileOrPath === 'string' ? fileOrPath : fileOrPath?.path;
    const originalName = typeof fileOrPath === 'object' ? fileOrPath?.filename || fileOrPath?.originalname : path.basename(filePath || 'upload.jpg');

    if (cloudName && apiKey && apiSecret) {
      try {
        const cloudinary = (await import('cloudinary')).v2;
        cloudinary.config({
          cloud_name: cloudName,
          api_key: apiKey,
          api_secret: apiSecret,
        });

        const result = await cloudinary.uploader.upload(filePath, {
          folder,
          resource_type: 'auto',
        });

        // Clean up local temp file if created by multer
        if (filePath && fs.existsSync(filePath) && filePath.includes('uploads')) {
          try { fs.unlinkSync(filePath); } catch {}
        }

        return result.secure_url;
      } catch (cloudErr) {
        console.warn('Cloudinary upload warning (falling back to local):', cloudErr.message);
      }
    }

    // Fallback to local URL path
    if (originalName) {
      return `/uploads/${path.basename(originalName)}`;
    }
    return `/uploads/${path.basename(filePath)}`;
  } catch (error) {
    console.error('Image upload error:', error.message);
    return '';
  }
};
