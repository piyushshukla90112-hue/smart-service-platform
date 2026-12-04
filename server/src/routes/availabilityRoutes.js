import express from 'express';
import {
  getAvailableSlots,
  getNextAvailableSlot,
  getProviderAvailability,
  updateProviderAvailability,
} from '../controllers/availabilityController.js';
import { verifyJWT } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.get('/service/:id/available-slots', getAvailableSlots);
router.get('/service/:id/next-available-slot', getNextAvailableSlot);
router.get('/me', verifyJWT, authorizeRoles('provider'), getProviderAvailability);
router.put('/me', verifyJWT, authorizeRoles('provider'), updateProviderAvailability);

export default router;
