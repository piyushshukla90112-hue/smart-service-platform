import express from 'express';
import {
  updateProfile,
  uploadAvatar,
  removeAvatar,
  uploadAvatarMiddleware,
} from '../controllers/userController.js';
import { verifyJWT } from '../middleware/auth.js';

const router = express.Router();

router.patch('/me', verifyJWT, updateProfile);
router.post('/me/avatar', verifyJWT, uploadAvatarMiddleware, uploadAvatar);
router.delete('/me/avatar', verifyJWT, removeAvatar);

export default router;
