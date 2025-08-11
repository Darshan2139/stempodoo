const express = require('express');
const {
  getRentals,
  getRental,
  createRental,
  updateRental,
  confirmRental,
  markPickedUp,
  processReturn,
  cancelRental,
  getRentalStats
} = require('../controllers/rentalController');

const { protect, authorize, checkRentalOwnership } = require('../middleware/auth');
const { validateRental, validateObjectId, validatePagination, validateDateRange } = require('../middleware/validation');

const router = express.Router();

// Protected routes (All authenticated users)
router.get('/', protect, validatePagination, validateDateRange, getRentals);
router.post('/', protect, validateRental, createRental);

// Single rental routes with ownership check
router.get('/:id', protect, validateObjectId('id'), getRental);
router.put('/:id', protect, validateObjectId('id'), updateRental);
router.put('/:id/cancel', protect, validateObjectId('id'), cancelRental);

// Staff-only operations
router.put(
  '/:id/confirm',
  protect,
  authorize('enduser'),
  validateObjectId('id'),
  confirmRental
);

router.put(
  '/:id/pickup',
  protect,
  authorize('enduser'),
  validateObjectId('id'),
  markPickedUp
);

router.put(
  '/:id/return',
  protect,
  authorize('enduser'),
  validateObjectId('id'),
  processReturn
);

// Statistics (Staff only)
router.get('/analytics/stats', protect, authorize('admin', 'staff'), getRentalStats);

module.exports = router;