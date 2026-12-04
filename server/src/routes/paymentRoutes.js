import express from 'express';
import { processMockPayment, getBookingPayment } from '../controllers/paymentController.js';
import { verifyJWT } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.post('/checkout', verifyJWT, authorizeRoles('customer'), processMockPayment);
router.get('/booking/:bookingId', verifyJWT, getBookingPayment);

export default router;
