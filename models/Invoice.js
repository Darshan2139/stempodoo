const mongoose = require('mongoose');

const invoiceItemSchema = new mongoose.Schema({
  description: {
    type: String,
    required: [true, 'Item description is required']
  },
  quantity: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [0, 'Quantity cannot be negative']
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
  taxRate: {
    type: Number,
    default: 0,
    min: [0, 'Tax rate cannot be negative'],
    max: [100, 'Tax rate cannot exceed 100%']
  },
  taxAmount: {
    type: Number,
    default: 0,
    min: [0, 'Tax amount cannot be negative']
  }
});

const invoiceSchema = new mongoose.Schema({
  invoiceNumber: {
    type: String,
    unique: true,
    required: true
  },
  rental: {
    type: mongoose.Schema.ObjectId,
    ref: 'Rental',
    required: [true, 'Rental is required']
  },
  customer: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: [true, 'Customer is required']
  },
  type: {
    type: String,
    enum: ['rental', 'deposit', 'damage', 'late_fee', 'refund'],
    default: 'rental'
  },
  status: {
    type: String,
    enum: ['draft', 'sent', 'paid', 'overdue', 'cancelled', 'refunded'],
    default: 'draft'
  },
  items: [invoiceItemSchema],
  billing: {
    customerName: {
      type: String,
      required: [true, 'Customer name is required']
    },
    customerEmail: {
      type: String,
      required: [true, 'Customer email is required']
    },
    customerPhone: String,
    billingAddress: {
      street: String,
      city: String,
      state: String,
      zipCode: String,
      country: String
    },
    gstNumber: String,
    companyName: String
  },
  amounts: {
    subtotal: {
      type: Number,
      required: [true, 'Subtotal is required'],
      min: [0, 'Subtotal cannot be negative']
    },
    discount: {
      amount: {
        type: Number,
        default: 0,
        min: [0, 'Discount amount cannot be negative']
      },
      percentage: {
        type: Number,
        default: 0,
        min: [0, 'Discount percentage cannot be negative'],
        max: [100, 'Discount percentage cannot exceed 100%']
      },
      description: String
    },
    tax: {
      amount: {
        type: Number,
        default: 0,
        min: [0, 'Tax amount cannot be negative']
      },
      percentage: {
        type: Number,
        default: 0,
        min: [0, 'Tax percentage cannot be negative'],
        max: [100, 'Tax percentage cannot exceed 100%']
      },
      type: {
        type: String,
        enum: ['GST', 'VAT', 'Sales Tax', 'Other'],
        default: 'GST'
      }
    },
    total: {
      type: Number,
      required: [true, 'Total amount is required'],
      min: [0, 'Total amount cannot be negative']
    }
  },
  paymentTerms: {
    type: String,
    enum: ['immediate', 'net_15', 'net_30', 'net_60', 'due_on_receipt'],
    default: 'due_on_receipt'
  },
  dueDate: {
    type: Date,
    required: [true, 'Due date is required']
  },
  issueDate: {
    type: Date,
    default: Date.now
  },
  paidDate: Date,
  paidAmount: {
    type: Number,
    default: 0,
    min: [0, 'Paid amount cannot be negative']
  },
  balanceAmount: {
    type: Number,
    default: 0,
    min: [0, 'Balance amount cannot be negative']
  },
  paymentMethod: {
    type: String,
    enum: ['cash', 'card', 'bank_transfer', 'upi', 'wallet', 'razorpay', 'other']
  },
  currency: {
    type: String,
    default: 'INR'
  },
  notes: String,
  termsAndConditions: String,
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
  emailHistory: [{
    sentAt: {
      type: Date,
      default: Date.now
    },
    sentTo: String,
    subject: String,
    status: {
      type: String,
      enum: ['sent', 'delivered', 'opened', 'failed'],
      default: 'sent'
    }
  }],
  reminders: [{
    sentAt: {
      type: Date,
      default: Date.now
    },
    type: {
      type: String,
      enum: ['email', 'sms', 'call'],
      default: 'email'
    },
    daysOverdue: Number,
    status: {
      type: String,
      enum: ['sent', 'delivered', 'failed'],
      default: 'sent'
    }
  }],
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
invoiceSchema.index({ invoiceNumber: 1 });
invoiceSchema.index({ rental: 1 });
invoiceSchema.index({ customer: 1 });
invoiceSchema.index({ status: 1 });
invoiceSchema.index({ dueDate: 1 });
invoiceSchema.index({ issueDate: -1 });

// Virtual for payments
invoiceSchema.virtual('payments', {
  ref: 'Payment',
  localField: '_id',
  foreignField: 'invoice'
});

// Virtual for is overdue
invoiceSchema.virtual('isOverdue').get(function() {
  if (this.status === 'paid' || this.status === 'cancelled') return false;
  return new Date() > this.dueDate;
});

// Virtual for days overdue
invoiceSchema.virtual('daysOverdue').get(function() {
  if (!this.isOverdue) return 0;
  const today = new Date();
  const diffTime = today - this.dueDate;
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Virtual for payment status
invoiceSchema.virtual('paymentStatus').get(function() {
  if (this.paidAmount === 0) return 'unpaid';
  if (this.paidAmount >= this.amounts.total) return 'paid';
  return 'partial';
});

// Pre-save middleware to generate invoice number
invoiceSchema.pre('save', async function(next) {
  if (this.isNew && !this.invoiceNumber) {
    const count = await this.constructor.countDocuments();
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    this.invoiceNumber = `INV-${year}${month}-${(count + 1).toString().padStart(6, '0')}`;
  }
  
  // Calculate amounts
  if (this.items && this.items.length > 0) {
    // Calculate subtotal
    this.amounts.subtotal = this.items.reduce((sum, item) => sum + item.totalPrice, 0);
    
    // Calculate total tax
    this.amounts.tax.amount = this.items.reduce((sum, item) => sum + item.taxAmount, 0);
    
    // Calculate total amount
    this.amounts.total = 
      this.amounts.subtotal + 
      this.amounts.tax.amount - 
      this.amounts.discount.amount;
  }
  
  // Calculate balance amount
  this.balanceAmount = this.amounts.total - this.paidAmount;
  
  // Set due date based on payment terms
  if (this.isNew && !this.dueDate) {
    const issueDate = this.issueDate || new Date();
    switch (this.paymentTerms) {
      case 'immediate':
      case 'due_on_receipt':
        this.dueDate = issueDate;
        break;
      case 'net_15':
        this.dueDate = new Date(issueDate.getTime() + (15 * 24 * 60 * 60 * 1000));
        break;
      case 'net_30':
        this.dueDate = new Date(issueDate.getTime() + (30 * 24 * 60 * 60 * 1000));
        break;
      case 'net_60':
        this.dueDate = new Date(issueDate.getTime() + (60 * 24 * 60 * 60 * 1000));
        break;
      default:
        this.dueDate = issueDate;
    }
  }
  
  next();
});

// Pre-save middleware to update status based on payment
invoiceSchema.pre('save', function(next) {
  if (this.balanceAmount <= 0 && this.paidAmount > 0) {
    this.status = 'paid';
    if (!this.paidDate) {
      this.paidDate = new Date();
    }
  } else if (this.paidAmount > 0 && this.balanceAmount > 0) {
    if (this.status === 'draft') {
      this.status = 'sent';
    }
  } else if (this.isOverdue && this.status !== 'paid' && this.status !== 'cancelled') {
    this.status = 'overdue';
  }
  
  next();
});

// Method to add payment
invoiceSchema.methods.addPayment = function(amount, paymentMethod = 'cash', notes = '') {
  this.paidAmount += amount;
  this.paymentMethod = paymentMethod;
  
  if (this.paidAmount >= this.amounts.total) {
    this.status = 'paid';
    this.paidDate = new Date();
  }
  
  return this.save();
};

// Method to send reminder
invoiceSchema.methods.sendReminder = async function(type = 'email') {
  this.reminders.push({
    type: type,
    daysOverdue: this.daysOverdue,
    status: 'sent'
  });
  
  return this.save();
};

// Static method to get overdue invoices
invoiceSchema.statics.getOverdueInvoices = function() {
  return this.find({
    status: { $in: ['sent', 'overdue'] },
    dueDate: { $lt: new Date() }
  }).populate('customer rental');
};

// Static method to get invoice statistics
invoiceSchema.statics.getStatistics = async function(startDate, endDate) {
  const pipeline = [
    {
      $match: {
        issueDate: {
          $gte: startDate,
          $lte: endDate
        }
      }
    },
    {
      $group: {
        _id: null,
        totalInvoices: { $sum: 1 },
        totalAmount: { $sum: '$amounts.total' },
        totalPaid: { $sum: '$paidAmount' },
        totalOutstanding: { $sum: '$balanceAmount' },
        paidInvoices: {
          $sum: {
            $cond: [{ $eq: ['$status', 'paid'] }, 1, 0]
          }
        },
        overdueInvoices: {
          $sum: {
            $cond: [{ $eq: ['$status', 'overdue'] }, 1, 0]
          }
        }
      }
    }
  ];
  
  const result = await this.aggregate(pipeline);
  return result[0] || {
    totalInvoices: 0,
    totalAmount: 0,
    totalPaid: 0,
    totalOutstanding: 0,
    paidInvoices: 0,
    overdueInvoices: 0
  };
};

module.exports = mongoose.model('Invoice', invoiceSchema);