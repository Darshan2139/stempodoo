const express = require('express');
const {
  getInvoices,
  getInvoice,
  createInvoice,
  updateInvoice,
  markInvoiceAsPaid,
  sendInvoiceEmail,
  downloadInvoicePDF,
  getInvoiceStats,
  deleteInvoice
} = require('../controllers/invoiceController');

const { protect, authorize } = require('../middleware/auth');
const { validateInvoice, validateObjectId, validatePagination, validateDateRange } = require('../middleware/validation');

const router = express.Router();

// Protected routes (All authenticated users)
router.get('/', protect, validatePagination, validateDateRange, getInvoices);
router.get('/:id', protect, validateObjectId('id'), getInvoice);
router.get('/:id/download', protect, validateObjectId('id'), downloadInvoicePDF);

// Staff-only routes
router.post(
  '/',
  protect,
  authorize('admin', 'staff'),
  validateInvoice,
  createInvoice
);

router.put(
  '/:id',
  protect,
  authorize('admin', 'staff'),
  validateObjectId('id'),
  updateInvoice
);

router.put(
  '/:id/pay',
  protect,
  authorize('admin', 'staff'),
  validateObjectId('id'),
  markInvoiceAsPaid
);

router.post(
  '/:id/send',
  protect,
  authorize('admin', 'staff'),
  validateObjectId('id'),
  sendInvoiceEmail
);

router.delete(
  '/:id',
  protect,
  authorize('enduser'),
  validateObjectId('id'),
  deleteInvoice
);

// Statistics (Staff only)
router.get('/analytics/stats', protect, authorize('admin', 'staff'), getInvoiceStats);

module.exports = router;