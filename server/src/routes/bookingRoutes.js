import express from 'express';
import {
  createBooking,
  getCustomerBookings,
  getProviderBookings,
  updateBookingStatus,
  cancelBooking,
  rescheduleBooking,
  assignStaffToBooking,
  getBookingTracking,
  updateBookingLocation,
} from '../controllers/bookingController.js';
import { getAdminBookings } from '../controllers/adminController.js';
import { verifyJWT } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.post('/', verifyJWT, authorizeRoles('customer'), createBooking);
router.get('/my', verifyJWT, authorizeRoles('customer'), getCustomerBookings);
router.get('/customer', verifyJWT, authorizeRoles('customer'), getCustomerBookings);
router.get('/provider', verifyJWT, authorizeRoles('provider'), getProviderBookings);
router.get('/', verifyJWT, authorizeRoles('admin'), getAdminBookings);
router.get('/all', verifyJWT, authorizeRoles('admin'), getAdminBookings);
router.get('/:id/tracking', verifyJWT, getBookingTracking);
router.post('/:id/location', verifyJWT, authorizeRoles('staff', 'admin'), updateBookingLocation);
router.patch('/:id/assign-staff', verifyJWT, authorizeRoles('provider', 'admin'), assignStaffToBooking);
router.patch('/:id/status', verifyJWT, authorizeRoles('provider', 'admin'), updateBookingStatus);
router.put('/:id/status', verifyJWT, authorizeRoles('provider', 'admin'), updateBookingStatus);
router.put('/:id/cancel', verifyJWT, cancelBooking);
router.put('/:id/reschedule', verifyJWT, rescheduleBooking);

export default router;

