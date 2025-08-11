const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError, asyncHandler } = require('./errorHandler');

// Protect routes - require authentication
const protect = asyncHandler(async (req, res, next) => {
  let token;

  // Check for token in header
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }
  // Check for token in cookies
  else if (req.cookies?.token) {
    token = req.cookies.token;
  }

  if (!token) {
    return next(new AppError('Not authorized to access this route', 401));
  }

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET, {
      issuer: process.env.APP_NAME || 'Rental Management System',
      audience: 'rental-app-users'
    });

    // Get user from database
    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return next(new AppError('No user found with this token', 401));
    }

    // Check if user is active
    if (!user.isActive) {
      return next(new AppError('User account is deactivated', 401));
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    // Add user to request object
    req.user = user;
    next();
  } catch (error) {
    return next(new AppError('Not authorized to access this route', 401));
  }
});

// Grant access to specific roles
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new AppError(`User role ${req.user.role} is not authorized to access this route`, 403));
    }
    next();
  };
};

// Check if user is customer or enduser accessing their own data
const authorizeOwnerOrEnduser = (req, res, next) => {
  const isOwner = req.user._id.toString() === req.params.userId || 
                  req.user._id.toString() === req.params.customerId;
  const isEnduser = req.user.role === 'enduser';

  if (!isOwner && !isEnduser) {
    return next(new AppError('Not authorized to access this resource', 403));
  }
  
  next();
};

// Optional authentication - doesn't require token but adds user if present
const optionalAuth = asyncHandler(async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies?.token) {
    token = req.cookies.token;
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      
      if (user && user.isActive) {
        req.user = user;
      }
    } catch (error) {
      // Continue without user if token is invalid
    }
  }

  next();
});

// Check if email is verified
const requireEmailVerification = (req, res, next) => {
  if (!req.user.isEmailVerified) {
    return next(new AppError('Please verify your email address to access this resource', 403));
  }
  next();
};

// Rate limiting for authentication attempts
const authRateLimit = require('express-rate-limit')({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // limit each IP to 5 requests per windowMs
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Middleware to check rental ownership
const checkRentalOwnership = asyncHandler(async (req, res, next) => {
  const Rental = require('../models/Rental');
  const rental = await Rental.findById(req.params.id || req.params.rentalId);

  if (!rental) {
    return next(new AppError('Rental not found', 404));
  }

  const isOwner = req.user._id.toString() === rental.customer.toString();
  const isEnduser = req.user.role === 'enduser';

  if (!isOwner && !isEnduser) {
    return next(new AppError('Not authorized to access this rental', 403));
  }

  req.rental = rental;
  next();
});

// Middleware to check invoice ownership
const checkInvoiceOwnership = asyncHandler(async (req, res, next) => {
  const Invoice = require('../models/Invoice');
  const invoice = await Invoice.findById(req.params.id || req.params.invoiceId);

  if (!invoice) {
    return next(new AppError('Invoice not found', 404));
  }

  const isOwner = req.user._id.toString() === invoice.customer.toString();
  const isEnduser = req.user.role === 'enduser';

  if (!isOwner && !isEnduser) {
    return next(new AppError('Not authorized to access this invoice', 403));
  }

  req.invoice = invoice;
  next();
});

// Middleware to log user activity
const logUserActivity = (activity) => {
  return asyncHandler(async (req, res, next) => {
    if (req.user) {
      // You could implement user activity logging here
      console.log(`User ${req.user._id} performed ${activity} at ${new Date()}`);
    }
    next();
  });
};

module.exports = {
  protect,
  authorize,
  authorizeOwnerOrEnduser,
  optionalAuth,
  requireEmailVerification,
  authRateLimit,
  checkRentalOwnership,
  checkInvoiceOwnership,
  logUserActivity
};