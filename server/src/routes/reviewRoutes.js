import express from 'express';
import { createReview, getServiceReviews } from '../controllers/reviewController.js';
import { verifyJWT } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.post('/', verifyJWT, authorizeRoles('customer'), createReview);
router.get('/service/:serviceId', getServiceReviews);

export default router;
