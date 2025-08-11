const mongoose = require('mongoose');

const rentalItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.ObjectId,
    ref: 'Product',
    required: [true, 'Product is required']
  },
  quantity: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [1, 'Quantity must be at least 1']
  },
  unitPrice: {
    type: Number,
    required: [true, 'Unit price is required'],
    min: [0, 'Unit price cannot be negative']
  },
  totalPrice: {
    type: Number,
    required: [true, 'Total price is required'],
    min: [0, 'Total price cannot be negative']
  },
  securityDeposit: {
    type: Number,
    default: 0,
    min: [0, 'Security deposit cannot be negative']
  },
  condition: {
    pickup: {
      type: String,
      enum: ['new', 'excellent', 'good', 'fair', 'poor']
    },
    return: {
      type: String,
      enum: ['new', 'excellent', 'good', 'fair', 'poor']
    }
  },
  damageCharges: {
    type: Number,
    default: 0,
    min: [0, 'Damage charges cannot be negative']
  },
  notes: String
});

const rentalSchema = new mongoose.Schema({
  rentalNumber: {
    type: String,
    unique: true,
    required: true
  },
  customer: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: [true, 'Customer is required']
  },
  items: [rentalItemSchema],
  rentalPeriod: {
    startDate: {
      type: Date,
      required: [true, 'Start date is required']
    },
    endDate: {
      type: Date,
      required: [true, 'End date is required']
    },
    actualStartDate: Date,
    actualEndDate: Date,
    duration: {
      value: {
        type: Number,
        required: [true, 'Duration value is required']
      },
      unit: {
        type: String,
        enum: ['hour', 'day', 'week', 'month'],
        required: [true, 'Duration unit is required']
      }
    }
  },
  pricing: {
    subtotal: {
      type: Number,
      required: [true, 'Subtotal is required'],
      min: [0, 'Subtotal cannot be negative']
    },
    totalSecurityDeposit: {
      type: Number,
      default: 0,
      min: [0, 'Total security deposit cannot be negative']
    },
    discount: {
      amount: {
        type: Number,
        default: 0,
        min: [0, 'Discount amount cannot be negative']
      },
      type: {
        type: String,
        enum: ['percentage', 'fixed'],
        default: 'fixed'
      },
      reason: String,
      couponCode: String
    },
    tax: {
      amount: {
        type: Number,
        default: 0,
        min: [0, 'Tax amount cannot be negative']
      },
      rate: {
        type: Number,
        default: 0,
        min: [0, 'Tax rate cannot be negative'],
        max: [100, 'Tax rate cannot exceed 100%']
      },
      type: {
        type: String,
        enum: ['GST', 'VAT', 'other'],
        default: 'GST'
      }
    },
    lateCharges: {
      type: Number,
      default: 0,
      min: [0, 'Late charges cannot be negative']
    },
    damageCharges: {
      type: Number,
      default: 0,
      min: [0, 'Damage charges cannot be negative']
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [0, 'Total amount cannot be negative']
    }
  },
  status: {
    type: String,
    enum: [
      'draft',
      'quotation',
      'confirmed',
      'picked_up',
      'returned',
      'cancelled',
      'overdue'
    ],
    default: 'draft'
  },
  paymentStatus: {
    type: String,
    enum: [
      'pending',
      'partial',
      'paid',
      'refunded',
      'failed'
    ],
    default: 'pending'
  },
  delivery: {
    type: {
      type: String,
      enum: ['pickup', 'delivery'],
      default: 'pickup'
    },
    address: {
      street: String,
      city: String,
      state: String,
      zipCode: String,
      country: String
    },
    instructions: String,
    scheduledPickupDate: Date,
    actualPickupDate: Date,
    scheduledReturnDate: Date,
    actualReturnDate: Date,
    pickupBy: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    },
    returnBy: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    }
  },
  pricelist: {
    type: mongoose.Schema.ObjectId,
    ref: 'Pricelist'
  },
  customerNotes: String,
  internalNotes: String,
  attachments: [{
    name: String,
    url: String,
    type: String,
    size: Number,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  reminders: {
    pickupSent: {
      type: Boolean,
      default: false
    },
    returnSent: {
      type: Boolean,
      default: false
    },
    overdueSent: {
      type: Boolean,
      default: false
    }
  },
  communication: [{
    type: {
      type: String,
      enum: ['email', 'sms', 'call', 'note'],
      required: true
    },
    subject: String,
    message: String,
    sentAt: {
      type: Date,
      default: Date.now
    },
    sentBy: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    },
    status: {
      type: String,
      enum: ['sent', 'delivered', 'read', 'failed'],
      default: 'sent'
    }
  }],
  rating: {
    score: {
      type: Number,
      min: 1,
      max: 5
    },
    review: String,
    ratedAt: Date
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
rentalSchema.index({ rentalNumber: 1 });
rentalSchema.index({ customer: 1 });
rentalSchema.index({ status: 1 });
rentalSchema.index({ paymentStatus: 1 });
rentalSchema.index({ 'rentalPeriod.startDate': 1, 'rentalPeriod.endDate': 1 });
rentalSchema.index({ createdAt: -1 });

// Virtual for rental invoice
rentalSchema.virtual('invoice', {
  ref: 'Invoice',
  localField: '_id',
  foreignField: 'rental',
  justOne: true
});

// Virtual for payments
rentalSchema.virtual('payments', {
  ref: 'Payment',
  localField: '_id',
  foreignField: 'rental'
});

// Virtual for is overdue
rentalSchema.virtual('isOverdue').get(function() {
  if (this.status === 'picked_up' && this.rentalPeriod.endDate) {
    return new Date() > this.rentalPeriod.endDate;
  }
  return false;
});

// Virtual for days overdue
rentalSchema.virtual('daysOverdue').get(function() {
  if (!this.isOverdue) return 0;
  const today = new Date();
  const endDate = this.rentalPeriod.endDate;
  const diffTime = today - endDate;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Pre-save middleware to generate rental number
rentalSchema.pre('save', async function(next) {
  if (this.isNew && !this.rentalNumber) {
    const count = await this.constructor.countDocuments();
    const year = new Date().getFullYear();
    this.rentalNumber = `RNT-${year}-${(count + 1).toString().padStart(6, '0')}`;
  }
  
  // Calculate total amounts
  if (this.items && this.items.length > 0) {
    this.pricing.subtotal = this.items.reduce((sum, item) => sum + item.totalPrice, 0);
    this.pricing.totalSecurityDeposit = this.items.reduce((sum, item) => sum + (item.securityDeposit * item.quantity), 0);
    this.pricing.damageCharges = this.items.reduce((sum, item) => sum + item.damageCharges, 0);
    
    // Calculate total amount
    this.pricing.totalAmount = 
      this.pricing.subtotal + 
      this.pricing.tax.amount + 
      this.pricing.lateCharges + 
      this.pricing.damageCharges - 
      this.pricing.discount.amount;
  }
  
  next();
});

// Pre-save middleware to validate dates
rentalSchema.pre('save', function(next) {
  if (this.rentalPeriod.startDate >= this.rentalPeriod.endDate) {
    return next(new Error('End date must be after start date'));
  }
  
  // Auto-update status based on dates and current status
  const now = new Date();
  if (this.status === 'picked_up' && this.rentalPeriod.endDate < now) {
    this.status = 'overdue';
  }
  
  next();
});

// Method to calculate late charges
rentalSchema.methods.calculateLateCharges = function() {
  if (!this.isOverdue) return 0;
  
  const daysLate = this.daysOverdue;
  const baseAmount = this.pricing.subtotal;
  
  // 2% per day late, capped at 50% of rental amount
  const lateChargeRate = 0.02;
  const maxLateCharge = baseAmount * 0.5;
  
  const calculatedCharges = baseAmount * lateChargeRate * daysLate;
  return Math.min(calculatedCharges, maxLateCharge);
};

// Method to check if rental can be modified
rentalSchema.methods.canBeModified = function() {
  return ['draft', 'quotation'].includes(this.status);
};

// Method to check if rental can be cancelled
rentalSchema.methods.canBeCancelled = function() {
  return ['draft', 'quotation', 'confirmed'].includes(this.status);
};

// Static method to get rental statistics
rentalSchema.statics.getStatistics = async function(startDate, endDate) {
  const pipeline = [
    {
      $match: {
        createdAt: {
          $gte: startDate,
          $lte: endDate
        }
      }
    },
    {
      $group: {
        _id: null,
        totalRentals: { $sum: 1 },
        totalRevenue: { $sum: '$pricing.totalAmount' },
        averageOrderValue: { $avg: '$pricing.totalAmount' },
        confirmedRentals: {
          $sum: {
            $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0]
          }
        },
        completedRentals: {
          $sum: {
            $cond: [{ $eq: ['$status', 'returned'] }, 1, 0]
          }
        },
        overdueRentals: {
          $sum: {
            $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0]
          }
        }
      }
    }
  ];
  
  const result = await this.aggregate(pipeline);
  return result[0] || {
    totalRentals: 0,
    totalRevenue: 0,
    averageOrderValue: 0,
    confirmedRentals: 0,
    completedRentals: 0,
    overdueRentals: 0
  };
};

module.exports = mongoose.model('Rental', rentalSchema);