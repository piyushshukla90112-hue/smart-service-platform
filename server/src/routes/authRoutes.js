import express from 'express';
import {
  register,
  login,
  refreshToken,
  logout,
  getMe,
  forgotPassword,
  resetPassword,
  upgradeToProvider,
  getDemoAccounts,
} from '../controllers/authController.js';
import { verifyJWT } from '../middleware/auth.js';
import { providerRegistrationUpload } from '../middleware/upload.js';

const router = express.Router();

router.get('/demo-accounts', getDemoAccounts);
router.post('/register', providerRegistrationUpload, register);
router.post('/login', login);
router.post('/upgrade-to-provider', verifyJWT, upgradeToProvider);
router.post('/refresh-token', refreshToken);
router.post('/logout', verifyJWT, logout);
router.get('/me', verifyJWT, getMe);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password/:token', resetPassword);


export default router;
