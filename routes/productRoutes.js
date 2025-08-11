const express = require('express');
const {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  uploadProductImages,
  deleteProductImage,
  checkAvailability,
  addProductReview,
  getProductCategories,
  getFeaturedProducts
} = require('../controllers/productController');

const { protect, authorize, optionalAuth } = require('../middleware/auth');
const { validateProduct, validateObjectId, validatePagination, validateSearch } = require('../middleware/validation');
const { uploadProductImages: uploadMiddleware, handleUploadErrors, convertToDataUrl, optimizeImages } = require('../middleware/upload');

const router = express.Router();

// Public routes
router.get('/', validatePagination, validateSearch, optionalAuth, getProducts);
router.get('/categories', getProductCategories);
router.get('/featured', getFeaturedProducts);
router.get('/:id', validateObjectId('id'), getProduct);
router.post('/:id/check-availability', validateObjectId('id'), checkAvailability);

// Protected routes (Customer)
router.post('/:id/reviews', protect, validateObjectId('id'), addProductReview);

// Protected routes (Staff/Admin only)
router.post(
  '/',
  protect,
  authorize('admin', 'staff'),
  validateProduct,
  createProduct
);

router.put(
  '/:id',
  protect,
  authorize('admin', 'staff'),
  validateObjectId('id'),
  validateProduct,
  updateProduct
);

router.delete(
  '/:id',
  protect,
  authorize('enduser'),
  validateObjectId('id'),
  deleteProduct
);

// Image upload routes
router.post(
  '/:id/images',
  protect,
  authorize('admin', 'staff'),
  validateObjectId('id'),
  uploadMiddleware,
  handleUploadErrors,
  optimizeImages(),
  convertToDataUrl,
  uploadProductImages
);

router.delete(
  '/:id/images/:imageId',
  protect,
  authorize('admin', 'staff'),
  validateObjectId('id'),
  validateObjectId('imageId'),
  deleteProductImage
);

module.exports = router;