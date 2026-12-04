import express from 'express';
import {
  getProviderStaff,
  createStaffMember,
  updateStaffMember,
  deleteStaffMember,
  getStaffJobs,
  updateStaffJobStatus,
} from '../controllers/staffController.js';
import { verifyJWT } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.use(verifyJWT);

router.get('/', authorizeRoles('provider', 'admin'), getProviderStaff);
router.post('/', authorizeRoles('provider', 'admin'), createStaffMember);
router.put('/:id', authorizeRoles('provider', 'admin'), updateStaffMember);
router.delete('/:id', authorizeRoles('provider', 'admin'), deleteStaffMember);

router.get('/jobs', authorizeRoles('staff', 'admin'), getStaffJobs);
router.patch(
  '/jobs/:bookingId/status',
  authorizeRoles('staff', 'admin'),
  upload.single('proofImage'),
  updateStaffJobStatus
);

export default router;
