const express = require('express');
const {
  getDashboardOverview,
  getRevenueAnalytics,
  getProductAnalytics,
  getCustomerAnalytics,
  getOperationalMetrics
} = require('../controllers/dashboardController');

const { protect, authorize } = require('../middleware/auth');
const { validateDateRange } = require('../middleware/validation');

const router = express.Router();

// All dashboard routes are staff-only
router.use(protect);
router.use(authorize('enduser'));

// Dashboard routes
router.get('/overview', getDashboardOverview);
router.get('/revenue', validateDateRange, getRevenueAnalytics);
router.get('/products', validateDateRange, getProductAnalytics);
router.get('/customers', validateDateRange, getCustomerAnalytics);
router.get('/operations', getOperationalMetrics);

module.exports = router;