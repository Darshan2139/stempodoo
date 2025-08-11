const mongoose = require('mongoose');

const priceRuleSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.ObjectId,
    ref: 'Product'
  },
  category: String, // If rule applies to entire category
  applicationType: {
    type: String,
    enum: ['product', 'category', 'all'],
    required: true
  },
  durationRules: [{
    unit: {
      type: String,
      enum: ['hour', 'day', 'week', 'month'],
      required: true
    },
    minDuration: {
      type: Number,
      default: 1,
      min: 1
    },
    maxDuration: Number,
    priceType: {
      type: String,
      enum: ['fixed', 'percentage_discount', 'percentage_markup'],
      required: true
    },
    value: {
      type: Number,
      required: true,
      min: 0
    }
  }],
  quantityRules: [{
    minQuantity: {
      type: Number,
      default: 1,
      min: 1
    },
    maxQuantity: Number,
    discountType: {
      type: String,
      enum: ['percentage', 'fixed_amount'],
      required: true
    },
    discountValue: {
      type: Number,
      required: true,
      min: 0
    }
  }],
  conditions: {
    minOrderValue: {
      type: Number,
      default: 0,
      min: 0
    },
    customerTypes: [{
      type: String,
      enum: ['individual', 'corporate']
    }],
    loyaltyTiers: [String],
    specificCustomers: [{
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    }],
    regions: [String],
    dayOfWeek: [{
      type: String,
      enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
    }],
    timeOfDay: {
      startTime: String, // Format: "HH:MM"
      endTime: String    // Format: "HH:MM"
    }
  },
  priority: {
    type: Number,
    default: 1,
    min: 1,
    max: 100
  }
});

const pricelistSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Pricelist name is required'],
    trim: true,
    maxlength: [100, 'Pricelist name cannot exceed 100 characters']
  },
  description: {
    type: String,
    maxlength: [500, 'Description cannot exceed 500 characters']
  },
  code: {
    type: String,
    required: [true, 'Pricelist code is required'],
    unique: true,
    trim: true,
    uppercase: true,
    maxlength: [20, 'Code cannot exceed 20 characters']
  },
  type: {
    type: String,
    enum: ['standard', 'promotional', 'customer_specific', 'seasonal', 'bulk'],
    default: 'standard'
  },
  currency: {
    type: String,
    default: 'INR'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isDefault: {
    type: Boolean,
    default: false
  },
  validFrom: {
    type: Date,
    default: Date.now
  },
  validUntil: Date,
  priceRules: [priceRuleSchema],
  applicableCustomers: [{
    customer: {
      type: mongoose.Schema.ObjectId,
      ref: 'User'
    },
    discountPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    }
  }],
  customerGroups: [{
    type: String,
    enum: ['individual', 'corporate', 'vip', 'wholesale', 'loyalty_gold', 'loyalty_silver', 'loyalty_bronze']
  }],
  regions: [String],
  minimumOrderValue: {
    type: Number,
    default: 0,
    min: 0
  },
  maximumDiscountPercentage: {
    type: Number,
    default: 100,
    min: 0,
    max: 100
  },
  automaticApplication: {
    type: Boolean,
    default: true
  },
  requiresApproval: {
    type: Boolean,
    default: false
  },
  approvedBy: {
    type: mongoose.Schema.ObjectId,
    ref: 'User'
  },
  usage: {
    totalOrders: {
      type: Number,
      default: 0
    },
    totalRevenue: {
      type: Number,
      default: 0
    },
    totalDiscount: {
      type: Number,
      default: 0
    }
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
pricelistSchema.index({ code: 1 });
pricelistSchema.index({ type: 1 });
pricelistSchema.index({ isActive: 1 });
pricelistSchema.index({ isDefault: 1 });
pricelistSchema.index({ validFrom: 1, validUntil: 1 });

// Virtual for is currently valid
pricelistSchema.virtual('isCurrentlyValid').get(function() {
  const now = new Date();
  const validFrom = this.validFrom || new Date(0);
  const validUntil = this.validUntil || new Date('2099-12-31');
  
  return this.isActive && now >= validFrom && now <= validUntil;
});

// Pre-save middleware to ensure only one default pricelist
pricelistSchema.pre('save', async function(next) {
  if (this.isDefault) {
    await this.constructor.updateMany(
      { _id: { $ne: this._id } },
      { isDefault: false }
    );
  }
  
  next();
});

// Method to calculate price for a product
pricelistSchema.methods.calculatePrice = function(product, duration, unit, quantity = 1, customer = null) {
  let basePrice = 0;
  let finalPrice = 0;
  let discountAmount = 0;
  let applicableRules = [];
  
  // Get base price from product
  switch (unit) {
    case 'hour':
      basePrice = product.rentalRates.hourly?.price || 0;
      break;
    case 'day':
      basePrice = product.rentalRates.daily?.price || 0;
      break;
    case 'week':
      basePrice = product.rentalRates.weekly?.price || 0;
      break;
    case 'month':
      basePrice = product.rentalRates.monthly?.price || 0;
      break;
    default:
      basePrice = product.rentalRates.daily?.price || 0;
  }
  
  if (basePrice === 0) {
    return {
      basePrice: 0,
      finalPrice: 0,
      discountAmount: 0,
      totalPrice: 0,
      applicableRules: []
    };
  }
  
  finalPrice = basePrice;
  
  // Sort price rules by priority (higher priority first)
  const sortedRules = this.priceRules.sort((a, b) => b.priority - a.priority);
  
  for (const rule of sortedRules) {
    let isApplicable = false;
    
    // Check if rule applies to this product
    if (rule.applicationType === 'all') {
      isApplicable = true;
    } else if (rule.applicationType === 'product' && rule.product?.toString() === product._id.toString()) {
      isApplicable = true;
    } else if (rule.applicationType === 'category' && rule.category === product.category) {
      isApplicable = true;
    }
    
    if (!isApplicable) continue;
    
    // Check duration rules
    const durationRule = rule.durationRules.find(dr => 
      dr.unit === unit && 
      duration >= dr.minDuration && 
      (dr.maxDuration === undefined || duration <= dr.maxDuration)
    );
    
    if (!durationRule) continue;
    
    // Check quantity rules
    let quantityDiscount = 0;
    const quantityRule = rule.quantityRules.find(qr => 
      quantity >= qr.minQuantity && 
      (qr.maxQuantity === undefined || quantity <= qr.maxQuantity)
    );
    
    if (quantityRule) {
      if (quantityRule.discountType === 'percentage') {
        quantityDiscount = (finalPrice * quantityRule.discountValue) / 100;
      } else {
        quantityDiscount = quantityRule.discountValue;
      }
    }
    
    // Check other conditions
    let conditionsMatch = true;
    
    if (rule.conditions.customerTypes?.length > 0 && customer) {
      conditionsMatch = conditionsMatch && rule.conditions.customerTypes.includes(customer.customerType);
    }
    
    if (rule.conditions.specificCustomers?.length > 0 && customer) {
      conditionsMatch = conditionsMatch && rule.conditions.specificCustomers.some(c => c.toString() === customer._id.toString());
    }
    
    // Add time-based conditions if needed
    if (rule.conditions.dayOfWeek?.length > 0) {
      const currentDay = new Date().toLocaleLowerCase().slice(0, 3) + 'day'; // monday, tuesday, etc.
      conditionsMatch = conditionsMatch && rule.conditions.dayOfWeek.includes(currentDay);
    }
    
    if (!conditionsMatch) continue;
    
    // Apply pricing rule
    let ruleDiscount = 0;
    switch (durationRule.priceType) {
      case 'fixed':
        finalPrice = durationRule.value;
        ruleDiscount = basePrice - finalPrice;
        break;
      case 'percentage_discount':
        ruleDiscount = (finalPrice * durationRule.value) / 100;
        finalPrice = finalPrice - ruleDiscount;
        break;
      case 'percentage_markup':
        const markup = (finalPrice * durationRule.value) / 100;
        finalPrice = finalPrice + markup;
        ruleDiscount = -markup; // Negative discount (markup)
        break;
    }
    
    // Add quantity discount
    finalPrice = finalPrice - quantityDiscount;
    ruleDiscount += quantityDiscount;
    
    discountAmount += ruleDiscount;
    applicableRules.push({
      rule: rule._id,
      name: rule.product ? `Product Rule` : `Category Rule (${rule.category})`,
      discount: ruleDiscount,
      quantityDiscount: quantityDiscount
    });
    
    // Break after first applicable rule (highest priority)
    break;
  }
  
  // Ensure price doesn't go below 0
  finalPrice = Math.max(0, finalPrice);
  const totalPrice = finalPrice * quantity * duration;
  
  return {
    basePrice,
    finalPrice,
    discountAmount,
    totalPrice,
    applicableRules,
    quantity,
    duration,
    unit
  };
};

// Method to check if pricelist is applicable to customer
pricelistSchema.methods.isApplicableToCustomer = function(customer) {
  if (!this.isCurrentlyValid) return false;
  
  // Check customer-specific assignment
  if (this.applicableCustomers.length > 0) {
    return this.applicableCustomers.some(ac => ac.customer.toString() === customer._id.toString());
  }
  
  // Check customer groups
  if (this.customerGroups.length > 0) {
    return this.customerGroups.includes(customer.customerType);
  }
  
  // Check regions
  if (this.regions.length > 0 && customer.address?.state) {
    return this.regions.includes(customer.address.state);
  }
  
  return true; // Default to applicable if no restrictions
};

// Static method to get applicable pricelists for customer and products
pricelistSchema.statics.getApplicablePricelists = function(customer, products = []) {
  const query = {
    isActive: true,
    validFrom: { $lte: new Date() },
    $or: [
      { validUntil: { $exists: false } },
      { validUntil: { $gte: new Date() } }
    ]
  };
  
  // Add customer-specific filters if customer is provided
  if (customer) {
    query.$or = [
      { applicableCustomers: { $size: 0 } }, // No specific customers
      { 'applicableCustomers.customer': customer._id },
      { customerGroups: { $in: [customer.customerType] } }
    ];
  }
  
  return this.find(query).sort({ priority: -1, isDefault: -1 });
};

// Static method to get best pricelist for customer
pricelistSchema.statics.getBestPricelistForCustomer = async function(customer) {
  const pricelists = await this.getApplicablePricelists(customer);
  
  // Return the highest priority pricelist, or default if none found
  return pricelists[0] || await this.findOne({ isDefault: true, isActive: true });
};

module.exports = mongoose.model('Pricelist', pricelistSchema);