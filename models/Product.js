const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Product name is required'],
    trim: true,
    maxlength: [100, 'Product name cannot exceed 100 characters']
  },
  description: {
    type: String,
    required: [true, 'Product description is required'],
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  shortDescription: {
    type: String,
    maxlength: [500, 'Short description cannot exceed 500 characters']
  },
  sku: {
    type: String,
    required: [true, 'SKU is required'],
    unique: true,
    trim: true,
    uppercase: true
  },
  category: {
    type: String,
    required: [true, 'Category is required'],
    enum: [
      'electronics',
      'furniture',
      'tools',
      'vehicles',
      'equipment',
      'appliances',
      'sports',
      'events',
      'clothing',
      'other'
    ]
  },
  subcategory: {
    type: String,
    trim: true
  },
  brand: {
    type: String,
    trim: true
  },
  model: {
    type: String,
    trim: true
  },
  images: [{
    url: {
      type: String,
      required: true
    },
    publicId: {
      type: String,
      required: true
    },
    isPrimary: {
      type: Boolean,
      default: false
    },
    alt: String
  }],
  specifications: [{
    name: {
      type: String,
      required: true
    },
    value: {
      type: String,
      required: true
    }
  }],
  rentalRates: {
    hourly: {
      price: { type: Number, min: 0 },
      minimumHours: { type: Number, default: 1, min: 1 }
    },
    daily: {
      price: { type: Number, min: 0 },
      minimumDays: { type: Number, default: 1, min: 1 }
    },
    weekly: {
      price: { type: Number, min: 0 },
      minimumWeeks: { type: Number, default: 1, min: 1 }
    },
    monthly: {
      price: { type: Number, min: 0 },
      minimumMonths: { type: Number, default: 1, min: 1 }
    }
  },
  inventory: {
    totalUnits: {
      type: Number,
      required: [true, 'Total units is required'],
      min: [0, 'Total units cannot be negative']
    },
    availableUnits: {
      type: Number,
      required: [true, 'Available units is required'],
      min: [0, 'Available units cannot be negative']
    },
    reservedUnits: {
      type: Number,
      default: 0,
      min: [0, 'Reserved units cannot be negative']
    },
    damagedUnits: {
      type: Number,
      default: 0,
      min: [0, 'Damaged units cannot be negative']
    }
  },
  securityDeposit: {
    type: Number,
    default: 0,
    min: [0, 'Security deposit cannot be negative']
  },
  condition: {
    type: String,
    enum: ['new', 'excellent', 'good', 'fair', 'poor'],
    default: 'good'
  },
  isRentable: {
    type: Boolean,
    default: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  tags: [String],
  weight: {
    value: Number,
    unit: {
      type: String,
      enum: ['kg', 'g', 'lb'],
      default: 'kg'
    }
  },
  dimensions: {
    length: Number,
    width: Number,
    height: Number,
    unit: {
      type: String,
      enum: ['cm', 'inch', 'm'],
      default: 'cm'
    }
  },
  location: {
    warehouse: {
      type: String,
      default: 'main'
    },
    shelf: String,
    zone: String
  },
  minRentalDuration: {
    value: {
      type: Number,
      default: 1
    },
    unit: {
      type: String,
      enum: ['hour', 'day', 'week', 'month'],
      default: 'day'
    }
  },
  maxRentalDuration: {
    value: Number,
    unit: {
      type: String,
      enum: ['hour', 'day', 'week', 'month'],
      default: 'month'
    }
  },
  maintenanceSchedule: {
    lastMaintenance: Date,
    nextMaintenance: Date,
    maintenanceInterval: {
      value: Number,
      unit: {
        type: String,
        enum: ['days', 'weeks', 'months'],
        default: 'months'
      }
    }
  },
  rating: {
    average: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    totalReviews: {
      type: Number,
      default: 0
    }
  },
  totalRentals: {
    type: Number,
    default: 0
  },
  totalRevenue: {
    type: Number,
    default: 0
  },
  createdBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  lastUpdatedBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
productSchema.index({ name: 'text', description: 'text', tags: 'text' });
productSchema.index({ category: 1, subcategory: 1 });
productSchema.index({ isRentable: 1, isActive: 1 });
productSchema.index({ sku: 1 });
productSchema.index({ brand: 1 });
productSchema.index({ 'rating.average': -1 });
productSchema.index({ totalRentals: -1 });

// Virtual for primary image
productSchema.virtual('primaryImage').get(function() {
  const primary = this.images.find(img => img.isPrimary);
  return primary || this.images[0] || null;
});

// Virtual for rental status
productSchema.virtual('rentalStatus').get(function() {
  if (this.inventory.availableUnits === 0) {
    return 'out_of_stock';
  } else if (this.inventory.availableUnits <= 2) {
    return 'low_stock';
  } else {
    return 'in_stock';
  }
});

// Virtual for utilization rate
productSchema.virtual('utilizationRate').get(function() {
  if (this.inventory.totalUnits === 0) return 0;
  return ((this.inventory.totalUnits - this.inventory.availableUnits) / this.inventory.totalUnits) * 100;
});

// Pre-save middleware to validate inventory
productSchema.pre('save', function(next) {
  const totalUsed = this.inventory.availableUnits + this.inventory.reservedUnits + this.inventory.damagedUnits;
  
  if (totalUsed > this.inventory.totalUnits) {
    return next(new Error('Sum of available, reserved, and damaged units cannot exceed total units'));
  }
  
  next();
});

// Pre-save middleware to ensure at least one primary image
productSchema.pre('save', function(next) {
  if (this.images.length > 0) {
    const hasPrimary = this.images.some(img => img.isPrimary);
    if (!hasPrimary) {
      this.images[0].isPrimary = true;
    }
    
    // Ensure only one primary image
    let primaryCount = 0;
    this.images.forEach((img, index) => {
      if (img.isPrimary) {
        primaryCount++;
        if (primaryCount > 1) {
          img.isPrimary = false;
        }
      }
    });
  }
  
  next();
});

// Method to get best rate for duration
productSchema.methods.getBestRate = function(duration, unit) {
  const rates = this.rentalRates;
  
  switch (unit) {
    case 'hour':
      return rates.hourly?.price || null;
    case 'day':
      if (duration >= 7 && rates.weekly?.price) {
        const weeklyRate = Math.ceil(duration / 7) * rates.weekly.price;
        const dailyRate = duration * (rates.daily?.price || 0);
        return rates.daily?.price && dailyRate < weeklyRate ? rates.daily.price : rates.weekly.price / 7;
      }
      return rates.daily?.price || null;
    case 'week':
      return rates.weekly?.price || null;
    case 'month':
      return rates.monthly?.price || null;
    default:
      return rates.daily?.price || null;
  }
};

// Method to check availability for dates
productSchema.methods.checkAvailability = async function(startDate, endDate, requiredUnits = 1) {
  const Rental = require('./Rental');
  
  const conflictingRentals = await Rental.find({
    product: this._id,
    status: { $in: ['confirmed', 'picked_up'] },
    $or: [
      {
        startDate: { $lte: endDate },
        endDate: { $gte: startDate }
      }
    ]
  });
  
  const reservedUnits = conflictingRentals.reduce((sum, rental) => sum + rental.quantity, 0);
  const availableForPeriod = this.inventory.availableUnits - reservedUnits;
  
  return availableForPeriod >= requiredUnits;
};

module.exports = mongoose.model('Product', productSchema);