import express from 'express';
import {
  getUserNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../controllers/notificationController.js';
import { verifyJWT } from '../middleware/auth.js';

const router = express.Router();

router.get('/', verifyJWT, getUserNotifications);
router.put('/:id/read', verifyJWT, markNotificationRead);
router.put('/read-all', verifyJWT, markAllNotificationsRead);

export default router;
