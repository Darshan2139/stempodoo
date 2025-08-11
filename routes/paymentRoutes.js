const express = require('express');
const {
  getPayments,
  getPayment,
  createPaymentOrder,
  verifyPayment,
  processCashPayment,
  processRefund,
  getPaymentStats,
  razorpayWebhook
} = require('../controllers/paymentController');

const { protect, authorize } = require('../middleware/auth');
const { validatePayment, validateObjectId, validatePagination, validateDateRange } = require('../middleware/validation');

const router = express.Router();

// Webhook route (no authentication required but signature verified)
router.post('/webhook', razorpayWebhook);

// Protected routes (All authenticated users)
router.get('/', protect, validatePagination, validateDateRange, getPayments);
router.get('/:id', protect, validateObjectId('id'), getPayment);

// Payment processing routes
router.post('/create-order', protect, createPaymentOrder);
router.post('/verify', protect, verifyPayment);

// Staff-only routes
router.post(
  '/cash',
  protect,
  authorize('enduser'),
  validatePayment,
  processCashPayment
);

router.post(
  '/:id/refund',
  protect,
  authorize('enduser'),
  validateObjectId('id'),
  processRefund
);

// Statistics (Staff only)
router.get('/analytics/stats', protect, authorize('admin', 'staff'), getPaymentStats);

module.exports = router;