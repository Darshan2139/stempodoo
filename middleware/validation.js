const { body, param, query, validationResult } = require('express-validator');
const { AppError } = require('./errorHandler');

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorMessages = errors.array().map(error => ({
      field: error.path,
      message: error.msg,
      value: error.value
    }));
    
    return next(new AppError('Validation failed', 400, errorMessages));
  }
  next();
};

// User validation rules
const validateUserRegistration = [
  body('firstName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('First name must be between 2 and 50 characters'),
  
  body('lastName')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Last name must be between 2 and 50 characters'),
  
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one uppercase letter, one lowercase letter, and one number'),
  
  body('phone')
    .isMobilePhone('en-IN')
    .withMessage('Please provide a valid Indian phone number'),
  
  body('customerType')
    .optional()
    .isIn(['individual', 'corporate'])
    .withMessage('Customer type must be either individual or corporate'),
  
  handleValidationErrors
];

const validateUserLogin = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  
  handleValidationErrors
];

// Product validation rules
const validateProduct = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Product name must be between 2 and 100 characters'),
  
  body('description')
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage('Description must be between 10 and 2000 characters'),
  
  body('sku')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('SKU must be between 2 and 50 characters')
    .isAlphanumeric('en-US', { ignore: '-_' })
    .withMessage('SKU can only contain letters, numbers, hyphens, and underscores'),
  
  body('category')
    .isIn(['electronics', 'furniture', 'tools', 'vehicles', 'equipment', 'appliances', 'sports', 'events', 'clothing', 'other'])
    .withMessage('Invalid category'),
  
  body('inventory.totalUnits')
    .isInt({ min: 0 })
    .withMessage('Total units must be a non-negative integer'),
  
  body('inventory.availableUnits')
    .isInt({ min: 0 })
    .withMessage('Available units must be a non-negative integer'),
  
  body('rentalRates.daily.price')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Daily price must be a non-negative number'),
  
  body('securityDeposit')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Security deposit must be a non-negative number'),
  
  handleValidationErrors
];

// Rental validation rules
const validateRental = [
  body('items')
    .isArray({ min: 1 })
    .withMessage('At least one item is required'),
  
  body('items.*.product')
    .isMongoId()
    .withMessage('Valid product ID is required'),
  
  body('items.*.quantity')
    .isInt({ min: 1 })
    .withMessage('Quantity must be at least 1'),
  
  body('rentalPeriod.startDate')
    .isISO8601()
    .toDate()
    .custom((value) => {
      if (value < new Date()) {
        throw new Error('Start date cannot be in the past');
      }
      return true;
    }),
  
  body('rentalPeriod.endDate')
    .isISO8601()
    .toDate()
    .custom((value, { req }) => {
      if (value <= new Date(req.body.rentalPeriod.startDate)) {
        throw new Error('End date must be after start date');
      }
      return true;
    }),
  
  body('rentalPeriod.duration.value')
    .isInt({ min: 1 })
    .withMessage('Duration value must be at least 1'),
  
  body('rentalPeriod.duration.unit')
    .isIn(['hour', 'day', 'week', 'month'])
    .withMessage('Duration unit must be hour, day, week, or month'),
  
  handleValidationErrors
];

// Invoice validation rules
const validateInvoice = [
  body('rental')
    .isMongoId()
    .withMessage('Valid rental ID is required'),
  
  body('type')
    .isIn(['rental', 'deposit', 'damage', 'late_fee', 'refund'])
    .withMessage('Invalid invoice type'),
  
  body('items')
    .isArray({ min: 1 })
    .withMessage('At least one item is required'),
  
  body('items.*.description')
    .trim()
    .notEmpty()
    .withMessage('Item description is required'),
  
  body('items.*.quantity')
    .isFloat({ min: 0 })
    .withMessage('Quantity must be non-negative'),
  
  body('items.*.unitPrice')
    .isFloat({ min: 0 })
    .withMessage('Unit price must be non-negative'),
  
  body('paymentTerms')
    .isIn(['immediate', 'net_15', 'net_30', 'net_60', 'due_on_receipt'])
    .withMessage('Invalid payment terms'),
  
  handleValidationErrors
];

// Payment validation rules
const validatePayment = [
  body('rental')
    .isMongoId()
    .withMessage('Valid rental ID is required'),
  
  body('amount')
    .isFloat({ min: 0.01 })
    .withMessage('Payment amount must be greater than 0'),
  
  body('method')
    .isIn(['cash', 'card', 'bank_transfer', 'upi', 'wallet', 'razorpay', 'cheque', 'other'])
    .withMessage('Invalid payment method'),
  
  body('currency')
    .optional()
    .isLength({ min: 3, max: 3 })
    .withMessage('Currency must be a 3-letter code'),
  
  handleValidationErrors
];

// Pricelist validation rules
const validatePricelist = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Pricelist name must be between 2 and 100 characters'),
  
  body('code')
    .trim()
    .isLength({ min: 2, max: 20 })
    .withMessage('Code must be between 2 and 20 characters')
    .isAlphanumeric('en-US', { ignore: '-_' })
    .withMessage('Code can only contain letters, numbers, hyphens, and underscores'),
  
  body('type')
    .isIn(['standard', 'promotional', 'customer_specific', 'seasonal', 'bulk'])
    .withMessage('Invalid pricelist type'),
  
  body('validFrom')
    .optional()
    .isISO8601()
    .toDate(),
  
  body('validUntil')
    .optional()
    .isISO8601()
    .toDate()
    .custom((value, { req }) => {
      if (value && req.body.validFrom && value <= new Date(req.body.validFrom)) {
        throw new Error('Valid until date must be after valid from date');
      }
      return true;
    }),
  
  handleValidationErrors
];

// Parameter validation rules
const validateObjectId = (paramName) => [
  param(paramName)
    .isMongoId()
    .withMessage(`Invalid ${paramName} format`),
  
  handleValidationErrors
];

// Query validation rules
const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  
  query('sortBy')
    .optional()
    .isLength({ min: 1 })
    .withMessage('Sort by field is required if provided'),
  
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc', '1', '-1'])
    .withMessage('Sort order must be asc, desc, 1, or -1'),
  
  handleValidationErrors
];

const validateDateRange = [
  query('startDate')
    .optional()
    .isISO8601()
    .toDate(),
  
  query('endDate')
    .optional()
    .isISO8601()
    .toDate()
    .custom((value, { req }) => {
      if (value && req.query.startDate && value <= new Date(req.query.startDate)) {
        throw new Error('End date must be after start date');
      }
      return true;
    }),
  
  handleValidationErrors
];

// File upload validation
const validateFileUpload = [
  body('fileType')
    .optional()
    .isIn(['image', 'document', 'receipt'])
    .withMessage('Invalid file type'),
  
  handleValidationErrors
];

// Notification validation
const validateNotification = [
  body('recipient')
    .isMongoId()
    .withMessage('Valid recipient ID is required'),
  
  body('type')
    .isIn([
      'rental_confirmation',
      'pickup_reminder',
      'return_reminder',
      'overdue_notice',
      'payment_confirmation',
      'payment_reminder',
      'invoice_generated',
      'rental_cancelled',
      'promotional',
      'other'
    ])
    .withMessage('Invalid notification type'),
  
  body('channel')
    .isIn(['email', 'sms', 'push', 'in_app'])
    .withMessage('Invalid notification channel'),
  
  body('subject')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Subject must be between 1 and 200 characters'),
  
  body('message')
    .trim()
    .isLength({ min: 1, max: 5000 })
    .withMessage('Message must be between 1 and 5000 characters'),
  
  handleValidationErrors
];

// Search validation
const validateSearch = [
  query('q')
    .optional()
    .isLength({ min: 1, max: 100 })
    .withMessage('Search query must be between 1 and 100 characters'),
  
  query('category')
    .optional()
    .isIn(['electronics', 'furniture', 'tools', 'vehicles', 'equipment', 'appliances', 'sports', 'events', 'clothing', 'other'])
    .withMessage('Invalid category'),
  
  query('minPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Minimum price must be non-negative'),
  
  query('maxPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Maximum price must be non-negative'),
  
  handleValidationErrors
];

module.exports = {
  handleValidationErrors,
  validateUserRegistration,
  validateUserLogin,
  validateProduct,
  validateRental,
  validateInvoice,
  validatePayment,
  validatePricelist,
  validateObjectId,
  validatePagination,
  validateDateRange,
  validateFileUpload,
  validateNotification,
  validateSearch
};