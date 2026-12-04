export const MIN_IMAGES = parseInt(process.env.MIN_IMAGES, 10) || 4;
export const MAX_IMAGES = parseInt(process.env.MAX_IMAGES, 10) || 100;
export const STAFF_MIN = parseInt(process.env.STAFF_MIN, 10) || 3;
export const MAX_FILE_SIZE_MB = parseInt(process.env.MAX_FILE_SIZE_MB, 10) || 5;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
