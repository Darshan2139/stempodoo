const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  recipient: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: [true, 'Recipient is required']
  },
  type: {
    type: String,
    enum: [
      'rental_confirmation',
      'pickup_reminder',
      'return_reminder',
      'overdue_notice',
      'payment_confirmation',
      'payment_reminder',
      'invoice_generated',
      'rental_cancelled',
      'rental_modified',
      'security_deposit_refund',
      'damage_assessment',
      'welcome',
      'password_reset',
      'email_verification',
      'promotional',
      'system_maintenance',
      'other'
    ],
    required: [true, 'Notification type is required']
  },
  channel: {
    type: String,
    enum: ['email', 'sms', 'push', 'in_app'],
    required: [true, 'Notification channel is required']
  },
  status: {
    type: String,
    enum: ['pending', 'sent', 'delivered', 'read', 'failed', 'cancelled'],
    default: 'pending'
  },
  priority: {
    type: String,
    enum: ['low', 'normal', 'high', 'urgent'],
    default: 'normal'
  },
  subject: {
    type: String,
    required: [true, 'Subject is required'],
    maxlength: [200, 'Subject cannot exceed 200 characters']
  },
  message: {
    type: String,
    required: [true, 'Message is required'],
    maxlength: [5000, 'Message cannot exceed 5000 characters']
  },
  htmlContent: String, // For email notifications
  templateId: String,
  templateData: {
    type: mongoose.Schema.Types.Mixed
  },
  metadata: {
    rental: {
      type: mongoose.Schema.ObjectId,
      ref: 'Rental'
    },
    invoice: {
      type: mongoose.Schema.ObjectId,
      ref: 'Invoice'
    },
    payment: {
      type: mongoose.Schema.ObjectId,
      ref: 'Payment'
    }
  },
  scheduledFor: {
    type: Date,
    default: Date.now
  },
  sentAt: Date,
  deliveredAt: Date,
  readAt: Date,
  failedAt: Date,
  retryCount: {
    type: Number,
    default: 0,
    max: 5
  },
  maxRetries: {
    type: Number,
    default: 3
  },
  errorMessage: String,
  externalId: String, // ID from email/SMS service provider
  providerResponse: {
    type: mongoose.Schema.Types.Mixed
  },
  tracking: {
    opened: {
      type: Boolean,
      default: false
    },
    openedAt: Date,
    clicked: {
      type: Boolean,
      default: false
    },
    clickedAt: Date,
    bounced: {
      type: Boolean,
      default: false
    },
    unsubscribed: {
      type: Boolean,
      default: false
    }
  },
  attachments: [{
    name: String,
    url: String,
    type: String,
    size: Number
  }],
  tags: [String],
  createdBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
notificationSchema.index({ recipient: 1, type: 1 });
notificationSchema.index({ status: 1 });
notificationSchema.index({ channel: 1 });
notificationSchema.index({ scheduledFor: 1 });
notificationSchema.index({ priority: 1 });
notificationSchema.index({ createdAt: -1 });

// Virtual for is overdue
notificationSchema.virtual('isOverdue').get(function() {
  return this.status === 'pending' && new Date() > this.scheduledFor;
});

// Virtual for can retry
notificationSchema.virtual('canRetry').get(function() {
  return this.status === 'failed' && this.retryCount < this.maxRetries;
});

// Pre-save middleware
notificationSchema.pre('save', function(next) {
  // Set timestamps based on status changes
  if (this.isModified('status')) {
    const now = new Date();
    
    switch (this.status) {
      case 'sent':
        if (!this.sentAt) this.sentAt = now;
        break;
      case 'delivered':
        if (!this.deliveredAt) this.deliveredAt = now;
        break;
      case 'read':
        if (!this.readAt) this.readAt = now;
        break;
      case 'failed':
        if (!this.failedAt) this.failedAt = now;
        break;
    }
  }
  
  next();
});

// Method to mark as sent
notificationSchema.methods.markAsSent = function(externalId = null, providerResponse = null) {
  this.status = 'sent';
  this.sentAt = new Date();
  
  if (externalId) {
    this.externalId = externalId;
  }
  
  if (providerResponse) {
    this.providerResponse = providerResponse;
  }
  
  return this.save();
};

// Method to mark as delivered
notificationSchema.methods.markAsDelivered = function() {
  this.status = 'delivered';
  this.deliveredAt = new Date();
  return this.save();
};

// Method to mark as read
notificationSchema.methods.markAsRead = function() {
  this.status = 'read';
  this.readAt = new Date();
  return this.save();
};

// Method to mark as failed
notificationSchema.methods.markAsFailed = function(errorMessage) {
  this.status = 'failed';
  this.failedAt = new Date();
  this.errorMessage = errorMessage;
  this.retryCount += 1;
  return this.save();
};

// Method to retry sending
notificationSchema.methods.retry = function() {
  if (!this.canRetry) {
    throw new Error('Maximum retry attempts reached');
  }
  
  this.status = 'pending';
  this.errorMessage = null;
  this.scheduledFor = new Date();
  
  return this.save();
};

// Method to track email opened
notificationSchema.methods.trackOpened = function() {
  if (!this.tracking.opened) {
    this.tracking.opened = true;
    this.tracking.openedAt = new Date();
    
    // Auto-mark as read if opened
    if (this.status === 'delivered') {
      this.status = 'read';
      this.readAt = new Date();
    }
    
    return this.save();
  }
};

// Method to track link clicked
notificationSchema.methods.trackClicked = function() {
  if (!this.tracking.clicked) {
    this.tracking.clicked = true;
    this.tracking.clickedAt = new Date();
    
    // Also track as opened if not already
    if (!this.tracking.opened) {
      this.trackOpened();
    }
    
    return this.save();
  }
};

// Static method to get pending notifications
notificationSchema.statics.getPendingNotifications = function(limit = 100) {
  return this.find({
    status: 'pending',
    scheduledFor: { $lte: new Date() }
  })
  .sort({ priority: 1, scheduledFor: 1 })
  .limit(limit)
  .populate('recipient', 'firstName lastName email phone preferences');
};

// Static method to get failed notifications that can be retried
notificationSchema.statics.getRetryableNotifications = function() {
  return this.find({
    status: 'failed',
    retryCount: { $lt: this.schema.obj.maxRetries.default }
  })
  .sort({ failedAt: 1 });
};

// Static method to create rental confirmation notification
notificationSchema.statics.createRentalConfirmation = function(rental, channel = 'email') {
  return this.create({
    recipient: rental.customer,
    type: 'rental_confirmation',
    channel: channel,
    subject: `Rental Confirmation - ${rental.rentalNumber}`,
    message: `Your rental order ${rental.rentalNumber} has been confirmed. Pickup is scheduled for ${rental.rentalPeriod.startDate.toLocaleDateString()}.`,
    metadata: { rental: rental._id },
    templateId: 'rental_confirmation',
    templateData: { rental }
  });
};

// Static method to create pickup reminder
notificationSchema.statics.createPickupReminder = function(rental, daysBefore, channel = 'email') {
  const pickupDate = rental.rentalPeriod.startDate;
  const reminderDate = new Date(pickupDate);
  reminderDate.setDate(reminderDate.getDate() - daysBefore);
  
  return this.create({
    recipient: rental.customer,
    type: 'pickup_reminder',
    channel: channel,
    subject: `Pickup Reminder - ${rental.rentalNumber}`,
    message: `This is a reminder that your rental pickup is scheduled for ${pickupDate.toLocaleDateString()}.`,
    metadata: { rental: rental._id },
    scheduledFor: reminderDate,
    templateId: 'pickup_reminder',
    templateData: { rental, daysBefore }
  });
};

// Static method to create return reminder
notificationSchema.statics.createReturnReminder = function(rental, daysBefore, channel = 'email') {
  const returnDate = rental.rentalPeriod.endDate;
  const reminderDate = new Date(returnDate);
  reminderDate.setDate(reminderDate.getDate() - daysBefore);
  
  return this.create({
    recipient: rental.customer,
    type: 'return_reminder',
    channel: channel,
    subject: `Return Reminder - ${rental.rentalNumber}`,
    message: `This is a reminder that your rental return is due on ${returnDate.toLocaleDateString()}.`,
    metadata: { rental: rental._id },
    scheduledFor: reminderDate,
    templateId: 'return_reminder',
    templateData: { rental, daysBefore }
  });
};

// Static method to create overdue notice
notificationSchema.statics.createOverdueNotice = function(rental, channel = 'email') {
  return this.create({
    recipient: rental.customer,
    type: 'overdue_notice',
    channel: channel,
    priority: 'high',
    subject: `OVERDUE: Return Required - ${rental.rentalNumber}`,
    message: `Your rental ${rental.rentalNumber} is now overdue. Please return the items immediately to avoid additional charges.`,
    metadata: { rental: rental._id },
    templateId: 'overdue_notice',
    templateData: { rental }
  });
};

// Static method to get notification statistics
notificationSchema.statics.getStatistics = async function(startDate, endDate) {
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
        totalNotifications: { $sum: 1 },
        sentNotifications: {
          $sum: { $cond: [{ $eq: ['$status', 'sent'] }, 1, 0] }
        },
        deliveredNotifications: {
          $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] }
        },
        readNotifications: {
          $sum: { $cond: [{ $eq: ['$status', 'read'] }, 1, 0] }
        },
        failedNotifications: {
          $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] }
        },
        emailNotifications: {
          $sum: { $cond: [{ $eq: ['$channel', 'email'] }, 1, 0] }
        },
        smsNotifications: {
          $sum: { $cond: [{ $eq: ['$channel', 'sms'] }, 1, 0] }
        }
      }
    }
  ];
  
  const result = await this.aggregate(pipeline);
  return result[0] || {
    totalNotifications: 0,
    sentNotifications: 0,
    deliveredNotifications: 0,
    readNotifications: 0,
    failedNotifications: 0,
    emailNotifications: 0,
    smsNotifications: 0
  };
};

module.exports = mongoose.model('Notification', notificationSchema);