const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  paymentNumber: {
    type: String,
    unique: true,
    required: true
  },
  rental: {
    type: mongoose.Schema.ObjectId,
    ref: 'Rental',
    required: [true, 'Rental is required']
  },
  invoice: {
    type: mongoose.Schema.ObjectId,
    ref: 'Invoice'
  },
  customer: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: [true, 'Customer is required']
  },
  type: {
    type: String,
    enum: ['payment', 'refund', 'partial_refund'],
    default: 'payment'
  },
  method: {
    type: String,
    enum: ['cash', 'card', 'bank_transfer', 'upi', 'wallet', 'razorpay', 'cheque', 'other'],
    required: [true, 'Payment method is required']
  },
  amount: {
    type: Number,
    required: [true, 'Payment amount is required'],
    min: [0.01, 'Payment amount must be greater than 0']
  },
  currency: {
    type: String,
    default: 'INR'
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed', 'cancelled', 'refunded'],
    default: 'pending'
  },
  // Razorpay specific fields
  razorpay: {
    orderId: String,
    paymentId: String,
    signature: String
  },
  // Bank transfer specific fields
  bankTransfer: {
    accountNumber: String,
    routingNumber: String,
    bankName: String,
    transactionId: String
  },
  // Card payment specific fields
  card: {
    last4: String,
    brand: String,
    expiryMonth: String,
    expiryYear: String
  },
  // UPI specific fields
  upi: {
    vpa: String,
    transactionId: String
  },
  // Cheque specific fields
  cheque: {
    chequeNumber: String,
    bankName: String,
    chequeDate: Date,
    clearanceDate: Date,
    status: {
      type: String,
      enum: ['pending', 'cleared', 'bounced'],
      default: 'pending'
    }
  },
  transactionId: String,
  gatewayResponse: {
    type: mongoose.Schema.Types.Mixed
  },
  failureReason: String,
  processedAt: Date,
  refundedAt: Date,
  refundAmount: {
    type: Number,
    default: 0,
    min: [0, 'Refund amount cannot be negative']
  },
  refundReason: String,
  notes: String,
  receipt: {
    url: String,
    publicId: String
  },
  fees: {
    gateway: {
      type: Number,
      default: 0
    },
    processing: {
      type: Number,
      default: 0
    },
    total: {
      type: Number,
      default: 0
    }
  },
  createdBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true
  },
  processedBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
paymentSchema.index({ paymentNumber: 1 });
paymentSchema.index({ rental: 1 });
paymentSchema.index({ customer: 1 });
paymentSchema.index({ status: 1 });
paymentSchema.index({ method: 1 });
paymentSchema.index({ 'razorpay.paymentId': 1 });
paymentSchema.index({ transactionId: 1 });
paymentSchema.index({ createdAt: -1 });

// Virtual for net amount (amount minus fees)
paymentSchema.virtual('netAmount').get(function() {
  return this.amount - this.fees.total;
});

// Virtual for is refundable
paymentSchema.virtual('isRefundable').get(function() {
  return this.status === 'completed' && 
         this.type !== 'refund' && 
         this.refundAmount < this.amount;
});

// Virtual for refundable amount
paymentSchema.virtual('refundableAmount').get(function() {
  if (!this.isRefundable) return 0;
  return this.amount - this.refundAmount;
});

// Pre-save middleware to generate payment number
paymentSchema.pre('save', async function(next) {
  if (this.isNew && !this.paymentNumber) {
    const count = await this.constructor.countDocuments();
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const prefix = this.type === 'refund' ? 'REF' : 'PAY';
    this.paymentNumber = `${prefix}-${year}${month}-${(count + 1).toString().padStart(6, '0')}`;
  }
  
  // Set processed date when status changes to completed
  if (this.isModified('status') && this.status === 'completed' && !this.processedAt) {
    this.processedAt = new Date();
  }
  
  // Set refunded date when refund amount is added
  if (this.isModified('refundAmount') && this.refundAmount > 0 && !this.refundedAt) {
    this.refundedAt = new Date();
  }
  
  next();
});

// Method to process payment
paymentSchema.methods.markAsCompleted = function(transactionId = null, processorResponse = null) {
  this.status = 'completed';
  this.processedAt = new Date();
  
  if (transactionId) {
    this.transactionId = transactionId;
  }
  
  if (processorResponse) {
    this.gatewayResponse = processorResponse;
  }
  
  return this.save();
};

// Method to mark payment as failed
paymentSchema.methods.markAsFailed = function(reason, processorResponse = null) {
  this.status = 'failed';
  this.failureReason = reason;
  
  if (processorResponse) {
    this.gatewayResponse = processorResponse;
  }
  
  return this.save();
};

// Method to process refund
paymentSchema.methods.processRefund = function(amount = null, reason = '') {
  const refundAmount = amount || this.amount;
  
  if (refundAmount > this.refundableAmount) {
    throw new Error('Refund amount exceeds refundable amount');
  }
  
  this.refundAmount += refundAmount;
  this.refundReason = reason;
  this.refundedAt = new Date();
  
  if (this.refundAmount >= this.amount) {
    this.status = 'refunded';
  }
  
  return this.save();
};

// Static method to get payment statistics
paymentSchema.statics.getStatistics = async function(startDate, endDate) {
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
        totalPayments: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
        totalFees: { $sum: '$fees.total' },
        totalRefunds: { $sum: '$refundAmount' },
        completedPayments: {
          $sum: {
            $cond: [{ $eq: ['$status', 'completed'] }, 1, 0]
          }
        },
        failedPayments: {
          $sum: {
            $cond: [{ $eq: ['$status', 'failed'] }, 1, 0]
          }
        },
        averagePaymentAmount: { $avg: '$amount' }
      }
    }
  ];
  
  const result = await this.aggregate(pipeline);
  return result[0] || {
    totalPayments: 0,
    totalAmount: 0,
    totalFees: 0,
    totalRefunds: 0,
    completedPayments: 0,
    failedPayments: 0,
    averagePaymentAmount: 0
  };
};

// Static method to get payment method breakdown
paymentSchema.statics.getPaymentMethodBreakdown = async function(startDate, endDate) {
  const pipeline = [
    {
      $match: {
        createdAt: {
          $gte: startDate,
          $lte: endDate
        },
        status: 'completed'
      }
    },
    {
      $group: {
        _id: '$method',
        count: { $sum: 1 },
        totalAmount: { $sum: '$amount' },
        averageAmount: { $avg: '$amount' }
      }
    },
    {
      $sort: { totalAmount: -1 }
    }
  ];
  
  return await this.aggregate(pipeline);
};

// Static method to get daily payment trends
paymentSchema.statics.getDailyPaymentTrends = async function(startDate, endDate) {
  const pipeline = [
    {
      $match: {
        createdAt: {
          $gte: startDate,
          $lte: endDate
        },
        status: 'completed'
      }
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt"
          }
        },
        count: { $sum: 1 },
        totalAmount: { $sum: '$amount' }
      }
    },
    {
      $sort: { "_id": 1 }
    }
  ];
  
  return await this.aggregate(pipeline);
};

module.exports = mongoose.model('Payment', paymentSchema);