const Rental = require('../models/Rental');
const Product = require('../models/Product');
const Invoice = require('../models/Invoice');
const Notification = require('../models/Notification');
const Pricelist = require('../models/Pricelist');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { buildQuery, buildSort, getPaginationData, generateRentalNumber } = require('../utils/helpers');
const emailService = require('../utils/email');

// @desc    Get user rentals
// @route   GET /api/rentals
// @access  Private
const getRentals = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  let query = buildQuery(req.query);
  
  // If not admin/staff, only show user's own rentals
  if (!['admin', 'staff'].includes(req.user.role)) {
    query.customer = req.user._id;
  }

  const sort = buildSort(req.query.sortBy || 'createdAt', req.query.sortOrder || 'desc');

  const rentals = await Rental.find(query)
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .populate('customer', 'firstName lastName email phone')
    .populate('items.product', 'name sku images')
    .populate('assignedTo', 'firstName lastName');

  const total = await Rental.countDocuments(query);
  const pagination = getPaginationData(page, limit, total);

  res.status(200).json({
    success: true,
    data: rentals,
    pagination
  });
});

// @desc    Get single rental
// @route   GET /api/rentals/:id
// @access  Private
const getRental = asyncHandler(async (req, res, next) => {
  let rental = await Rental.findById(req.params.id)
    .populate('customer', 'firstName lastName email phone address')
    .populate('items.product', 'name sku description images rentalRates')
    .populate('assignedTo', 'firstName lastName phone')
    .populate('createdBy', 'firstName lastName')
    .populate('pricelist', 'name');

  if (!rental) {
    return next(new AppError('Rental not found', 404));
  }

  // Check access rights
  const isOwner = rental.customer._id.toString() === req.user._id.toString();
  const isStaff = ['admin', 'staff'].includes(req.user.role);

  if (!isOwner && !isStaff) {
    return next(new AppError('Not authorized to view this rental', 403));
  }

  res.status(200).json({
    success: true,
    data: rental
  });
});

// @desc    Create rental order
// @route   POST /api/rentals
// @access  Private
const createRental = asyncHandler(async (req, res, next) => {
  const { items, rentalPeriod, deliveryAddress, notes, paymentMethod } = req.body;

  // Validate rental items
  if (!items || items.length === 0) {
    return next(new AppError('At least one item is required', 400));
  }

  // Validate and populate products
  const populatedItems = [];
  let totalSubtotal = 0;

  for (const item of items) {
    const product = await Product.findById(item.product);
    if (!product) {
      return next(new AppError(`Product not found: ${item.product}`, 404));
    }

    if (!product.isRentable) {
      return next(new AppError(`Product ${product.name} is not available for rental`, 400));
    }

    // Check availability
    const isAvailable = await product.checkAvailability(
      new Date(rentalPeriod.startDate),
      new Date(rentalPeriod.endDate),
      item.quantity
    );

    if (!isAvailable) {
      return next(new AppError(`Product ${product.name} is not available for the selected period`, 400));
    }

    // Get applicable pricelist
    const pricelist = await Pricelist.getBestPricelistForCustomer(req.user);
    
    // Calculate pricing
    let pricing;
    if (pricelist) {
      pricing = pricelist.calculatePrice(
        product,
        rentalPeriod.duration.value,
        rentalPeriod.duration.unit,
        item.quantity,
        req.user
      );
    } else {
      // Fallback to product base pricing
      const basePrice = product.rentalRates[rentalPeriod.duration.unit]?.price || 0;
      pricing = {
        basePrice,
        finalPrice: basePrice,
        totalPrice: basePrice * item.quantity * rentalPeriod.duration.value,
        discountAmount: 0
      };
    }

    const populatedItem = {
      product: product._id,
      quantity: item.quantity,
      unitPrice: pricing.finalPrice,
      totalPrice: pricing.totalPrice,
      notes: item.notes
    };

    populatedItems.push(populatedItem);
    totalSubtotal += pricing.totalPrice;
  }

  // Generate rental number
  const count = await Rental.countDocuments();
  const rentalNumber = generateRentalNumber('RNT', null, count + 1);

  // Calculate security deposit
  const securityDeposit = populatedItems.reduce((total, item) => {
    const product = items.find(i => i.product === item.product.toString());
    return total + (product.securityDeposit || 0) * item.quantity;
  }, 0);

  // Calculate taxes (example: 18% GST)
  const taxRate = 0.18;
  const taxAmount = totalSubtotal * taxRate;
  const totalAmount = totalSubtotal + taxAmount + securityDeposit;

  const rentalData = {
    rentalNumber,
    customer: req.user._id,
    items: populatedItems,
    rentalPeriod: {
      startDate: new Date(rentalPeriod.startDate),
      endDate: new Date(rentalPeriod.endDate),
      duration: rentalPeriod.duration
    },
    pricing: {
      subtotal: totalSubtotal,
      taxAmount,
      securityDeposit,
      totalAmount,
      discountAmount: 0
    },
    deliveryAddress: deliveryAddress || req.user.address,
    notes,
    paymentMethod: paymentMethod || 'cash',
    status: 'quotation',
    createdBy: req.user._id
  };

  const rental = await Rental.create(rentalData);

  // Populate the created rental
  await rental.populate('customer', 'firstName lastName email phone');
  await rental.populate('items.product', 'name sku images');

  // Send confirmation email
  try {
    await emailService.sendRentalConfirmation(rental, req.user);
    
    // Create notification
    await Notification.createRentalConfirmation(rental);
  } catch (error) {
    console.error('Failed to send rental confirmation:', error);
  }

  res.status(201).json({
    success: true,
    message: 'Rental order created successfully',
    data: rental
  });
});

// @desc    Update rental
// @route   PUT /api/rentals/:id
// @access  Private (Owner or Staff)
const updateRental = asyncHandler(async (req, res, next) => {
  let rental = await Rental.findById(req.params.id);

  if (!rental) {
    return next(new AppError('Rental not found', 404));
  }

  // Check access rights
  const isOwner = rental.customer.toString() === req.user._id.toString();
  const isStaff = ['admin', 'staff'].includes(req.user.role);

  if (!isOwner && !isStaff) {
    return next(new AppError('Not authorized to update this rental', 403));
  }

  // Prevent updates to confirmed/active rentals by customers
  if (isOwner && !isStaff && ['confirmed', 'picked_up'].includes(rental.status)) {
    return next(new AppError('Cannot modify rental after confirmation', 400));
  }

  const allowedUpdates = isStaff 
    ? ['status', 'assignedTo', 'deliveryAddress', 'notes', 'actualPickupDate', 'actualReturnDate', 'condition']
    : ['deliveryAddress', 'notes'];

  const updates = {};
  Object.keys(req.body).forEach(key => {
    if (allowedUpdates.includes(key)) {
      updates[key] = req.body[key];
    }
  });

  rental = await Rental.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true
  }).populate('customer', 'firstName lastName email phone')
    .populate('items.product', 'name sku images');

  res.status(200).json({
    success: true,
    message: 'Rental updated successfully',
    data: rental
  });
});

// @desc    Confirm rental
// @route   PUT /api/rentals/:id/confirm
// @access  Private (Staff only)
const confirmRental = asyncHandler(async (req, res, next) => {
  const rental = await Rental.findById(req.params.id)
    .populate('customer', 'firstName lastName email')
    .populate('items.product', 'name sku inventory');

  if (!rental) {
    return next(new AppError('Rental not found', 404));
  }

  if (rental.status !== 'quotation') {
    return next(new AppError('Only quotations can be confirmed', 400));
  }

  // Reserve inventory
  for (const item of rental.items) {
    const product = await Product.findById(item.product._id);
    if (product.inventory.availableUnits < item.quantity) {
      return next(new AppError(`Insufficient inventory for ${product.name}`, 400));
    }
    
    product.inventory.availableUnits -= item.quantity;
    product.inventory.reservedUnits += item.quantity;
    await product.save();
  }

  rental.status = 'confirmed';
  rental.confirmedAt = new Date();
  rental.confirmedBy = req.user._id;
  await rental.save();

  // Generate invoice
  try {
    const invoiceData = {
      customer: rental.customer._id,
      rental: rental._id,
      type: 'rental',
      items: rental.items.map(item => ({
        description: `Rental: ${item.product.name}`,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice
      })),
      amounts: {
        subtotal: rental.pricing.subtotal,
        taxAmount: rental.pricing.taxAmount,
        total: rental.pricing.totalAmount
      },
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
      paymentTerms: 'due_on_pickup'
    };

    await Invoice.create(invoiceData);
  } catch (error) {
    console.error('Failed to create invoice:', error);
  }

  // Schedule pickup reminder
  try {
    const reminderDate = new Date(rental.rentalPeriod.startDate);
    reminderDate.setDate(reminderDate.getDate() - 1); // 1 day before pickup

    await Notification.createPickupReminder(rental, 1);
  } catch (error) {
    console.error('Failed to schedule pickup reminder:', error);
  }

  res.status(200).json({
    success: true,
    message: 'Rental confirmed successfully',
    data: rental
  });
});

// @desc    Mark rental as picked up
// @route   PUT /api/rentals/:id/pickup
// @access  Private (Staff only)
const markPickedUp = asyncHandler(async (req, res, next) => {
  const rental = await Rental.findById(req.params.id);

  if (!rental) {
    return next(new AppError('Rental not found', 404));
  }

  if (rental.status !== 'confirmed') {
    return next(new AppError('Only confirmed rentals can be picked up', 400));
  }

  rental.status = 'picked_up';
  rental.actualPickupDate = new Date();
  rental.pickupBy = req.user._id;
  
  if (req.body.condition) {
    rental.condition = req.body.condition;
  }

  await rental.save();

  // Schedule return reminder
  try {
    await Notification.createReturnReminder(rental, 1);
  } catch (error) {
    console.error('Failed to schedule return reminder:', error);
  }

  res.status(200).json({
    success: true,
    message: 'Rental marked as picked up successfully',
    data: rental
  });
});

// @desc    Process rental return
// @route   PUT /api/rentals/:id/return
// @access  Private (Staff only)
const processReturn = asyncHandler(async (req, res, next) => {
  const rental = await Rental.findById(req.params.id)
    .populate('items.product', 'name sku inventory');

  if (!rental) {
    return next(new AppError('Rental not found', 404));
  }

  if (rental.status !== 'picked_up' && rental.status !== 'overdue') {
    return next(new AppError('Only picked up or overdue rentals can be returned', 400));
  }

  const { condition, damageNotes, lateFees = 0 } = req.body;

  // Release inventory
  for (const item of rental.items) {
    const product = await Product.findById(item.product._id);
    product.inventory.reservedUnits -= item.quantity;
    product.inventory.availableUnits += item.quantity;
    await product.save();
  }

  rental.status = 'returned';
  rental.actualReturnDate = new Date();
  rental.returnCondition = condition;
  rental.damageNotes = damageNotes;
  rental.returnProcessedBy = req.user._id;

  // Add late fees if any
  if (lateFees > 0) {
    rental.pricing.lateCharges = lateFees;
    rental.pricing.totalAmount += lateFees;
  }

  await rental.save();

  // Process security deposit refund if no damage
  if (!damageNotes && rental.pricing.securityDeposit > 0) {
    // Create refund record (implement payment refund logic)
    console.log(`Security deposit refund needed: ₹${rental.pricing.securityDeposit}`);
  }

  res.status(200).json({
    success: true,
    message: 'Rental return processed successfully',
    data: rental
  });
});

// @desc    Cancel rental
// @route   PUT /api/rentals/:id/cancel
// @access  Private
const cancelRental = asyncHandler(async (req, res, next) => {
  const rental = await Rental.findById(req.params.id)
    .populate('items.product', 'name inventory');

  if (!rental) {
    return next(new AppError('Rental not found', 404));
  }

  // Check access rights
  const isOwner = rental.customer.toString() === req.user._id.toString();
  const isStaff = ['admin', 'staff'].includes(req.user.role);

  if (!isOwner && !isStaff) {
    return next(new AppError('Not authorized to cancel this rental', 403));
  }

  if (!['quotation', 'confirmed'].includes(rental.status)) {
    return next(new AppError('Only quotations and confirmed rentals can be cancelled', 400));
  }

  const { reason } = req.body;

  // Release reserved inventory if confirmed
  if (rental.status === 'confirmed') {
    for (const item of rental.items) {
      const product = await Product.findById(item.product._id);
      product.inventory.reservedUnits -= item.quantity;
      product.inventory.availableUnits += item.quantity;
      await product.save();
    }
  }

  rental.status = 'cancelled';
  rental.cancelledAt = new Date();
  rental.cancelledBy = req.user._id;
  rental.cancellationReason = reason;

  await rental.save();

  res.status(200).json({
    success: true,
    message: 'Rental cancelled successfully',
    data: rental
  });
});

// @desc    Get rental statistics
// @route   GET /api/rentals/stats
// @access  Private (Staff only)
const getRentalStats = asyncHandler(async (req, res) => {
  const stats = await Rental.getStatistics();
  
  res.status(200).json({
    success: true,
    data: stats
  });
});

module.exports = {
  getRentals,
  getRental,
  createRental,
  updateRental,
  confirmRental,
  markPickedUp,
  processReturn,
  cancelRental,
  getRentalStats
};