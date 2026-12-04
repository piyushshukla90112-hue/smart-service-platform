import express from 'express';
import {
  getCustomerStats,
  getProviderStats,
  getAdminStats,
  getAdminProviders,
  approveOrSuspendProvider,
  getSystemSettings,
  updateSystemSettings,
} from '../controllers/analyticsController.js';
import { verifyJWT } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.get('/customer', verifyJWT, authorizeRoles('customer'), getCustomerStats);
router.get('/provider', verifyJWT, authorizeRoles('provider'), getProviderStats);
router.get('/admin', verifyJWT, authorizeRoles('admin'), getAdminStats);
router.get('/admin/providers', verifyJWT, authorizeRoles('admin'), getAdminProviders);
router.put(
  '/admin/providers/:providerProfileId',
  verifyJWT,
  authorizeRoles('admin'),
  approveOrSuspendProvider
);
router.get('/admin/settings', verifyJWT, authorizeRoles('admin'), getSystemSettings);
router.put('/admin/settings', verifyJWT, authorizeRoles('admin'), updateSystemSettings);

export default router;

