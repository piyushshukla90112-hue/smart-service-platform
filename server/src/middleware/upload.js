import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { ApiResponse } from '../utils/apiResponse.js';

export const MAX_FILE_SIZE_MB = Number(process.env.MAX_FILE_SIZE_MB) || 5;
export const MAX_IMAGES = Number(process.env.MAX_IMAGES) || 100;
export const MIN_IMAGES = Number(process.env.MIN_IMAGES) || 4;

const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

export const cleanupUploadedFiles = (files) => {
  if (!files) return;
  const list = Array.isArray(files) ? files : Object.values(files).flat();
  for (const f of list) {
    try {
      if (f && f.path && fs.existsSync(f.path)) {
        fs.unlinkSync(f.path);
      }
    } catch (err) {
      console.error('Failed to cleanup file:', f.path, err.message);
    }
  }
};

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  },
});

const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
const allowedExts = ['.jpg', '.jpeg', '.png', '.webp'];

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype.toLowerCase();

  if (allowedMimes.includes(mime) && allowedExts.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPG, JPEG, PNG, and WEBP images are allowed!'), false);
  }
};

export const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_MB * 1024 * 1024 }, // 5MB
});

const providerMulter = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_MB * 1024 * 1024,
    files: Math.max(500, (MAX_IMAGES * 5) + 50),
  },
});

export const providerRegistrationUpload = (req, res, next) => {
  // If request is not multipart/form-data (e.g. JSON customer registration), pass through
  if (!req.is('multipart/form-data')) {
    return next();
  }

  providerMulter.any()(req, res, (err) => {
    if (err) {
      cleanupUploadedFiles(req.files);
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json(
          new ApiResponse(400, null, `File size exceeds the limit of ${MAX_FILE_SIZE_MB}MB per image.`)
        );
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json(
          new ApiResponse(400, null, `Total files uploaded exceeds the allowed maximum.`)
        );
      }
      return res.status(400).json(new ApiResponse(400, null, err.message || 'File upload error'));
    }
    next();
  });
};
