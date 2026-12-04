import express from 'express';
import {
  getCategories,
  getCategoryBySlug,
  getCategoryProviders,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../controllers/categoryController.js';
import { verifyJWT } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.get('/', getCategories);
router.get('/:slug', getCategoryBySlug);
router.get('/:slug/providers', getCategoryProviders);
router.post('/', verifyJWT, authorizeRoles('admin'), createCategory);
router.put('/:id', verifyJWT, authorizeRoles('admin'), updateCategory);
router.delete('/:id', verifyJWT, authorizeRoles('admin'), deleteCategory);

export default router;
