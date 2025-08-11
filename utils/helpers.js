const crypto = require('crypto');
const moment = require('moment');

// Generate random string
const generateRandomString = (length = 10) => {
  return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
};

// Generate UUID
const generateUUID = () => {
  return crypto.randomUUID();
};

// Hash string using crypto
const hashString = (str, algorithm = 'sha256') => {
  return crypto.createHash(algorithm).update(str).digest('hex');
};

// Format currency
const formatCurrency = (amount, currency = 'INR', locale = 'en-IN') => {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 2
  }).format(amount);
};

// Format date
const formatDate = (date, format = 'DD/MM/YYYY') => {
  return moment(date).format(format);
};

// Calculate date difference
const calculateDateDifference = (startDate, endDate, unit = 'days') => {
  const start = moment(startDate);
  const end = moment(endDate);
  return end.diff(start, unit);
};

// Add business days to date
const addBusinessDays = (date, days) => {
  const result = moment(date);
  let addedDays = 0;
  
  while (addedDays < days) {
    result.add(1, 'day');
    if (result.day() !== 0 && result.day() !== 6) { // Skip weekends
      addedDays++;
    }
  }
  
  return result.toDate();
};

// Check if date is business day
const isBusinessDay = (date) => {
  const day = moment(date).day();
  return day !== 0 && day !== 6; // Not Sunday (0) or Saturday (6)
};

// Generate pagination object
const getPaginationData = (page = 1, limit = 10, total = 0) => {
  const currentPage = parseInt(page);
  const itemsPerPage = parseInt(limit);
  const totalItems = parseInt(total);
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = Math.min(startIndex + itemsPerPage, totalItems);
  
  return {
    currentPage,
    itemsPerPage,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    hasNextPage: currentPage < totalPages,
    hasPreviousPage: currentPage > 1,
    nextPage: currentPage < totalPages ? currentPage + 1 : null,
    previousPage: currentPage > 1 ? currentPage - 1 : null
  };
};

// Build MongoDB query object
const buildQuery = (filters) => {
  const query = {};
  
  Object.keys(filters).forEach(key => {
    const value = filters[key];
    
    if (value === undefined || value === null || value === '') {
      return;
    }
    
    // Handle different filter types
    switch (key) {
      case 'search':
        if (value.trim()) {
          query.$or = [
            { name: { $regex: value, $options: 'i' } },
            { description: { $regex: value, $options: 'i' } },
            { sku: { $regex: value, $options: 'i' } }
          ];
        }
        break;
        
      case 'minPrice':
        query['rentalRates.daily.price'] = { ...query['rentalRates.daily.price'], $gte: parseFloat(value) };
        break;
        
      case 'maxPrice':
        query['rentalRates.daily.price'] = { ...query['rentalRates.daily.price'], $lte: parseFloat(value) };
        break;
        
      case 'startDate':
        query.createdAt = { ...query.createdAt, $gte: new Date(value) };
        break;
        
      case 'endDate':
        query.createdAt = { ...query.createdAt, $lte: new Date(value) };
        break;
        
      case 'status':
        if (Array.isArray(value)) {
          query[key] = { $in: value };
        } else {
          query[key] = value;
        }
        break;
        
      case 'category':
      case 'customerType':
      case 'role':
        query[key] = value;
        break;
        
      default:
        query[key] = value;
    }
  });
  
  return query;
};

// Build sort object
const buildSort = (sortBy = 'createdAt', sortOrder = 'desc') => {
  const sort = {};
  const order = sortOrder === 'asc' || sortOrder === '1' ? 1 : -1;
  sort[sortBy] = order;
  return sort;
};

// Calculate rental price based on duration
const calculateRentalPrice = (basePrice, duration, unit, discountPercentage = 0) => {
  let totalPrice = basePrice * duration;
  
  // Apply volume discounts
  if (unit === 'week' && duration >= 4) {
    totalPrice *= 0.9; // 10% discount for monthly rentals
  } else if (unit === 'day' && duration >= 7) {
    totalPrice *= 0.95; // 5% discount for weekly rentals
  }
  
  // Apply additional discount
  if (discountPercentage > 0) {
    totalPrice *= (1 - discountPercentage / 100);
  }
  
  return Math.round(totalPrice * 100) / 100; // Round to 2 decimal places
};

// Generate rental number
const generateRentalNumber = (prefix = 'RNT', year = null, sequence = 1) => {
  const currentYear = year || new Date().getFullYear();
  const paddedSequence = sequence.toString().padStart(6, '0');
  return `${prefix}-${currentYear}-${paddedSequence}`;
};

// Generate invoice number
const generateInvoiceNumber = (prefix = 'INV', year = null, month = null, sequence = 1) => {
  const currentYear = year || new Date().getFullYear();
  const currentMonth = month || String(new Date().getMonth() + 1).padStart(2, '0');
  const paddedSequence = sequence.toString().padStart(6, '0');
  return `${prefix}-${currentYear}${currentMonth}-${paddedSequence}`;
};

// Validate email format
const isValidEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

// Validate phone number (Indian)
const isValidIndianPhone = (phone) => {
  const phoneRegex = /^[6-9]\d{9}$/;
  return phoneRegex.test(phone);
};

// Sanitize string for URL
const slugify = (text) => {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
};

// Calculate late fees
const calculateLateFees = (originalAmount, daysLate, dailyRate = 0.02, maxRate = 0.5) => {
  const lateChargeRate = Math.min(dailyRate * daysLate, maxRate);
  return Math.round(originalAmount * lateChargeRate * 100) / 100;
};

// Get date ranges for reports
const getDateRanges = () => {
  const now = moment();
  
  return {
    today: {
      start: now.clone().startOf('day').toDate(),
      end: now.clone().endOf('day').toDate()
    },
    yesterday: {
      start: now.clone().subtract(1, 'day').startOf('day').toDate(),
      end: now.clone().subtract(1, 'day').endOf('day').toDate()
    },
    thisWeek: {
      start: now.clone().startOf('week').toDate(),
      end: now.clone().endOf('week').toDate()
    },
    lastWeek: {
      start: now.clone().subtract(1, 'week').startOf('week').toDate(),
      end: now.clone().subtract(1, 'week').endOf('week').toDate()
    },
    thisMonth: {
      start: now.clone().startOf('month').toDate(),
      end: now.clone().endOf('month').toDate()
    },
    lastMonth: {
      start: now.clone().subtract(1, 'month').startOf('month').toDate(),
      end: now.clone().subtract(1, 'month').endOf('month').toDate()
    },
    thisYear: {
      start: now.clone().startOf('year').toDate(),
      end: now.clone().endOf('year').toDate()
    },
    lastYear: {
      start: now.clone().subtract(1, 'year').startOf('year').toDate(),
      end: now.clone().subtract(1, 'year').endOf('year').toDate()
    },
    last30Days: {
      start: now.clone().subtract(30, 'days').startOf('day').toDate(),
      end: now.clone().endOf('day').toDate()
    },
    last90Days: {
      start: now.clone().subtract(90, 'days').startOf('day').toDate(),
      end: now.clone().endOf('day').toDate()
    }
  };
};

// Deep merge objects
const deepMerge = (target, source) => {
  const output = Object.assign({}, target);
  if (isObject(target) && isObject(source)) {
    Object.keys(source).forEach(key => {
      if (isObject(source[key])) {
        if (!(key in target)) {
          Object.assign(output, { [key]: source[key] });
        } else {
          output[key] = deepMerge(target[key], source[key]);
        }
      } else {
        Object.assign(output, { [key]: source[key] });
      }
    });
  }
  return output;
};

// Check if value is object
const isObject = (item) => {
  return item && typeof item === 'object' && !Array.isArray(item);
};

// Remove null/undefined values from object
const removeEmptyValues = (obj) => {
  const cleaned = {};
  
  Object.keys(obj).forEach(key => {
    const value = obj[key];
    if (value !== null && value !== undefined && value !== '') {
      if (isObject(value)) {
        const nestedCleaned = removeEmptyValues(value);
        if (Object.keys(nestedCleaned).length > 0) {
          cleaned[key] = nestedCleaned;
        }
      } else {
        cleaned[key] = value;
      }
    }
  });
  
  return cleaned;
};

// Generate random color hex
const generateRandomColor = () => {
  return '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');
};

// Calculate percentage
const calculatePercentage = (value, total) => {
  if (total === 0) return 0;
  return Math.round((value / total) * 100 * 100) / 100;
};

// Format file size
const formatFileSize = (bytes, decimals = 2) => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

// Mask sensitive data
const maskEmail = (email) => {
  const [local, domain] = email.split('@');
  const maskedLocal = local.charAt(0) + '*'.repeat(local.length - 2) + local.charAt(local.length - 1);
  return maskedLocal + '@' + domain;
};

const maskPhone = (phone) => {
  if (phone.length <= 4) return phone;
  return phone.slice(0, 2) + '*'.repeat(phone.length - 4) + phone.slice(-2);
};

// Retry function with exponential backoff
const retryWithBackoff = async (fn, maxRetries = 3, baseDelay = 1000) => {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      
      const delay = baseDelay * Math.pow(2, i);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
};

module.exports = {
  generateRandomString,
  generateUUID,
  hashString,
  formatCurrency,
  formatDate,
  calculateDateDifference,
  addBusinessDays,
  isBusinessDay,
  getPaginationData,
  buildQuery,
  buildSort,
  calculateRentalPrice,
  generateRentalNumber,
  generateInvoiceNumber,
  isValidEmail,
  isValidIndianPhone,
  slugify,
  calculateLateFees,
  getDateRanges,
  deepMerge,
  isObject,
  removeEmptyValues,
  generateRandomColor,
  calculatePercentage,
  formatFileSize,
  maskEmail,
  maskPhone,
  retryWithBackoff
};