import express from 'express';
import {
  getServices,
  getServiceById,
  getRecommendedServices,
  createService,
  updateService,
  deleteService,
  getProviderServices,
  generateServiceImages,
  uploadServiceImages,
} from '../controllers/serviceController.js';
import { verifyJWT } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.get('/', getServices);
router.get('/recommendations', getRecommendedServices);
router.get('/provider/me', verifyJWT, authorizeRoles('provider'), getProviderServices);
router.post(
  '/generate-image',
  verifyJWT,
  authorizeRoles('provider', 'admin'),
  generateServiceImages
);
router.post(
  '/upload-image',
  verifyJWT,
  authorizeRoles('provider', 'admin'),
  upload.array('images', 5),
  uploadServiceImages
);
router.get('/:id', getServiceById);


router.post(
  '/',
  verifyJWT,
  authorizeRoles('provider', 'admin'),
  upload.array('images', 5),
  createService
);

router.put(
  '/:id',
  verifyJWT,
  authorizeRoles('provider', 'admin'),
  upload.array('images', 5),
  updateService
);

router.delete('/:id', verifyJWT, authorizeRoles('provider', 'admin'), deleteService);

export default router;
