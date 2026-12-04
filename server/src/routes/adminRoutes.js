import express from 'express';
import {
  getAdminBookings,
  getAdminCustomers,
  getAdminServiceImageAudit,
  updateAdminServiceImages,
} from '../controllers/adminController.js';
import { verifyJWT } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.use(verifyJWT, authorizeRoles('admin'));

router.get('/bookings', getAdminBookings);
router.get('/customers', getAdminCustomers);
router.get('/services/image-audit', getAdminServiceImageAudit);
router.put('/services/:id/images', upload.array('images', 8), updateAdminServiceImages);

export default router;
