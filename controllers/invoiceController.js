const Invoice = require('../models/Invoice');
const Rental = require('../models/Rental');
const Payment = require('../models/Payment');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { buildQuery, buildSort, getPaginationData } = require('../utils/helpers');
const emailService = require('../utils/email');
const PDFDocument = require('pdfkit');
const path = require('path');
const fs = require('fs');

// @desc    Get user invoices
// @route   GET /api/invoices
// @access  Private
const getInvoices = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  let query = buildQuery(req.query);
  
  // If not admin/staff, only show user's own invoices
  if (!['admin', 'staff'].includes(req.user.role)) {
    query.customer = req.user._id;
  }

  const sort = buildSort(req.query.sortBy || 'createdAt', req.query.sortOrder || 'desc');

  const invoices = await Invoice.find(query)
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .populate('customer', 'firstName lastName email phone')
    .populate('rental', 'rentalNumber rentalPeriod')
    .populate('createdBy', 'firstName lastName');

  const total = await Invoice.countDocuments(query);
  const pagination = getPaginationData(page, limit, total);

  res.status(200).json({
    success: true,
    data: invoices,
    pagination
  });
});

// @desc    Get single invoice
// @route   GET /api/invoices/:id
// @access  Private
const getInvoice = asyncHandler(async (req, res, next) => {
  const invoice = await Invoice.findById(req.params.id)
    .populate('customer', 'firstName lastName email phone address companyName gstNumber')
    .populate('rental', 'rentalNumber rentalPeriod items')
    .populate('createdBy', 'firstName lastName')
    .populate({
      path: 'rental',
      populate: {
        path: 'items.product',
        select: 'name sku'
      }
    });

  if (!invoice) {
    return next(new AppError('Invoice not found', 404));
  }

  // Check access rights
  const isOwner = invoice.customer._id.toString() === req.user._id.toString();
  const isStaff = ['admin', 'staff'].includes(req.user.role);

  if (!isOwner && !isStaff) {
    return next(new AppError('Not authorized to view this invoice', 403));
  }

  res.status(200).json({
    success: true,
    data: invoice
  });
});

// @desc    Create invoice
// @route   POST /api/invoices
// @access  Private (Staff only)
const createInvoice = asyncHandler(async (req, res, next) => {
  const { 
    customer, 
    rental, 
    type, 
    items, 
    paymentTerms, 
    dueDate,
    notes,
    discount 
  } = req.body;

  // Validate customer
  const User = require('../models/User');
  const customerDoc = await User.findById(customer);
  if (!customerDoc) {
    return next(new AppError('Customer not found', 404));
  }

  // Validate rental if provided
  let rentalDoc = null;
  if (rental) {
    rentalDoc = await Rental.findById(rental).populate('items.product');
    if (!rentalDoc) {
      return next(new AppError('Rental not found', 404));
    }
  }

  // Calculate amounts
  const subtotal = items.reduce((total, item) => {
    return total + (item.quantity * item.unitPrice);
  }, 0);

  let discountAmount = 0;
  if (discount) {
    discountAmount = discount.type === 'percentage' 
      ? (subtotal * discount.value / 100)
      : discount.value;
  }

  const discountedSubtotal = subtotal - discountAmount;
  
  // Calculate tax (18% GST as example)
  const taxRate = 0.18;
  const taxAmount = discountedSubtotal * taxRate;
  const total = discountedSubtotal + taxAmount;

  // Set billing address
  const billingAddress = customerDoc.address || {};

  const invoiceData = {
    customer: customer,
    rental: rental || null,
    type: type || 'rental',
    items: items,
    amounts: {
      subtotal: subtotal,
      discount: {
        type: discount?.type || 'fixed',
        value: discount?.value || 0,
        amount: discountAmount
      },
      tax: {
        type: 'GST',
        rate: taxRate,
        amount: taxAmount
      },
      total: total
    },
    billing: {
      customerName: `${customerDoc.firstName} ${customerDoc.lastName}`,
      customerEmail: customerDoc.email,
      companyName: customerDoc.companyName,
      gstNumber: customerDoc.gstNumber,
      billingAddress: billingAddress
    },
    paymentTerms: paymentTerms || 'due_on_receipt',
    dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    notes: notes,
    status: 'pending',
    createdBy: req.user._id
  };

  const invoice = await Invoice.create(invoiceData);
  await invoice.populate('customer', 'firstName lastName email');

  // Send invoice email
  try {
    await emailService.sendInvoice(invoice, customerDoc);
  } catch (error) {
    console.error('Failed to send invoice email:', error);
  }

  res.status(201).json({
    success: true,
    message: 'Invoice created successfully',
    data: invoice
  });
});

// @desc    Update invoice
// @route   PUT /api/invoices/:id
// @access  Private (Staff only)
const updateInvoice = asyncHandler(async (req, res, next) => {
  let invoice = await Invoice.findById(req.params.id);

  if (!invoice) {
    return next(new AppError('Invoice not found', 404));
  }

  // Prevent updates to paid invoices
  if (invoice.status === 'paid') {
    return next(new AppError('Cannot modify paid invoices', 400));
  }

  const allowedUpdates = ['items', 'paymentTerms', 'dueDate', 'notes', 'status'];
  const updates = {};
  
  Object.keys(req.body).forEach(key => {
    if (allowedUpdates.includes(key)) {
      updates[key] = req.body[key];
    }
  });

  // Recalculate amounts if items changed
  if (updates.items) {
    const subtotal = updates.items.reduce((total, item) => {
      return total + (item.quantity * item.unitPrice);
    }, 0);

    const taxRate = invoice.amounts.tax.rate;
    const taxAmount = subtotal * taxRate;
    const total = subtotal + taxAmount;

    updates.amounts = {
      ...invoice.amounts,
      subtotal: subtotal,
      tax: {
        ...invoice.amounts.tax,
        amount: taxAmount
      },
      total: total
    };
  }

  invoice = await Invoice.findByIdAndUpdate(req.params.id, updates, {
    new: true,
    runValidators: true
  }).populate('customer', 'firstName lastName email');

  res.status(200).json({
    success: true,
    message: 'Invoice updated successfully',
    data: invoice
  });
});

// @desc    Mark invoice as paid
// @route   PUT /api/invoices/:id/pay
// @access  Private (Staff only)
const markInvoiceAsPaid = asyncHandler(async (req, res, next) => {
  const invoice = await Invoice.findById(req.params.id);

  if (!invoice) {
    return next(new AppError('Invoice not found', 404));
  }

  if (invoice.status === 'paid') {
    return next(new AppError('Invoice is already marked as paid', 400));
  }

  const { paymentAmount, paymentMethod = 'cash', notes } = req.body;
  const amountToPay = paymentAmount || invoice.amounts.total;

  // Create payment record
  const paymentData = {
    customer: invoice.customer,
    invoice: invoice._id,
    rental: invoice.rental,
    amount: amountToPay,
    method: paymentMethod,
    status: 'completed',
    processedAt: new Date(),
    notes: notes,
    createdBy: req.user._id,
    processedBy: req.user._id
  };

  const payment = await Payment.create(paymentData);

  // Update invoice
  invoice.status = amountToPay >= invoice.amounts.total ? 'paid' : 'partially_paid';
  invoice.paidAmount = (invoice.paidAmount || 0) + amountToPay;
  invoice.paidAt = new Date();
  await invoice.save();

  res.status(200).json({
    success: true,
    message: 'Invoice payment processed successfully',
    data: {
      invoice: invoice,
      payment: payment
    }
  });
});

// @desc    Send invoice email
// @route   POST /api/invoices/:id/send
// @access  Private (Staff only)
const sendInvoiceEmail = asyncHandler(async (req, res, next) => {
  const invoice = await Invoice.findById(req.params.id)
    .populate('customer', 'firstName lastName email');

  if (!invoice) {
    return next(new AppError('Invoice not found', 404));
  }

  try {
    await emailService.sendInvoice(invoice, invoice.customer);
    
    // Update sent date
    invoice.sentAt = new Date();
    await invoice.save();

    res.status(200).json({
      success: true,
      message: 'Invoice sent successfully'
    });
  } catch (error) {
    console.error('Failed to send invoice:', error);
    return next(new AppError('Failed to send invoice email', 500));
  }
});

// @desc    Download invoice PDF
// @route   GET /api/invoices/:id/download
// @access  Private
const downloadInvoicePDF = asyncHandler(async (req, res, next) => {
  const invoice = await Invoice.findById(req.params.id)
    .populate('customer', 'firstName lastName email phone address companyName gstNumber')
    .populate('rental', 'rentalNumber rentalPeriod')
    .populate('createdBy', 'firstName lastName');

  if (!invoice) {
    return next(new AppError('Invoice not found', 404));
  }

  // Check access rights
  const isOwner = invoice.customer._id.toString() === req.user._id.toString();
  const isStaff = ['admin', 'staff'].includes(req.user.role);

  if (!isOwner && !isStaff) {
    return next(new AppError('Not authorized to download this invoice', 403));
  }

  try {
    // Create PDF
    const doc = new PDFDocument({ margin: 50 });
    
    // Set response headers
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=invoice-${invoice.invoiceNumber}.pdf`);
    
    // Pipe PDF to response
    doc.pipe(res);

    // Add content to PDF
    generateInvoicePDF(doc, invoice);

    // Finalize PDF
    doc.end();
  } catch (error) {
    console.error('PDF generation error:', error);
    return next(new AppError('Failed to generate PDF', 500));
  }
});

// Helper function to generate PDF content
function generateInvoicePDF(doc, invoice) {
  // Header
  doc.fontSize(20).text('INVOICE', 50, 50);
  doc.fontSize(12).text(`Invoice #: ${invoice.invoiceNumber}`, 50, 80);
  doc.text(`Date: ${invoice.issueDate.toLocaleDateString()}`, 50, 95);
  doc.text(`Due Date: ${invoice.dueDate.toLocaleDateString()}`, 50, 110);

  // Company info (left side)
  doc.fontSize(14).text('From:', 50, 140);
  doc.fontSize(12).text('Rental Management System', 50, 160);
  doc.text('[Your Company Address]', 50, 175);
  doc.text('[City, State, ZIP]', 50, 190);
  doc.text('[Phone Number]', 50, 205);

  // Customer info (right side)
  doc.fontSize(14).text('Bill To:', 350, 140);
  doc.fontSize(12).text(invoice.billing.customerName, 350, 160);
  if (invoice.billing.companyName) {
    doc.text(invoice.billing.companyName, 350, 175);
  }
  if (invoice.billing.billingAddress.street) {
    doc.text(invoice.billing.billingAddress.street, 350, 190);
  }
  if (invoice.billing.billingAddress.city) {
    doc.text(`${invoice.billing.billingAddress.city}, ${invoice.billing.billingAddress.state} ${invoice.billing.billingAddress.zipCode}`, 350, 205);
  }

  // Items table
  const tableTop = 250;
  const itemCodeX = 50;
  const descriptionX = 150;
  const quantityX = 350;
  const priceX = 400;
  const totalX = 500;

  // Table header
  doc.fontSize(12)
     .text('Item', itemCodeX, tableTop)
     .text('Description', descriptionX, tableTop)
     .text('Qty', quantityX, tableTop)
     .text('Price', priceX, tableTop)
     .text('Total', totalX, tableTop);

  // Draw header line
  doc.moveTo(50, tableTop + 15)
     .lineTo(550, tableTop + 15)
     .stroke();

  // Items
  let position = tableTop + 30;
  invoice.items.forEach((item, i) => {
    doc.text(i + 1, itemCodeX, position)
       .text(item.description, descriptionX, position)
       .text(item.quantity, quantityX, position)
       .text(`₹${item.unitPrice.toFixed(2)}`, priceX, position)
       .text(`₹${item.totalPrice.toFixed(2)}`, totalX, position);
    
    position += 20;
  });

  // Totals
  const totalsX = 400;
  position += 20;
  
  doc.text(`Subtotal: ₹${invoice.amounts.subtotal.toFixed(2)}`, totalsX, position);
  position += 15;
  
  if (invoice.amounts.discount.amount > 0) {
    doc.text(`Discount: -₹${invoice.amounts.discount.amount.toFixed(2)}`, totalsX, position);
    position += 15;
  }
  
  doc.text(`Tax (${invoice.amounts.tax.type}): ₹${invoice.amounts.tax.amount.toFixed(2)}`, totalsX, position);
  position += 15;
  
  doc.fontSize(14)
     .text(`Total: ₹${invoice.amounts.total.toFixed(2)}`, totalsX, position);

  // Footer
  if (invoice.notes) {
    doc.fontSize(10)
       .text(`Notes: ${invoice.notes}`, 50, position + 50);
  }

  doc.fontSize(8)
     .text('Thank you for your business!', 50, position + 80);
}

// @desc    Get invoice statistics
// @route   GET /api/invoices/stats
// @access  Private (Staff only)
const getInvoiceStats = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  
  const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const end = endDate ? new Date(endDate) : new Date();

  const stats = await Invoice.getStatistics(start, end);

  res.status(200).json({
    success: true,
    data: stats
  });
});

// @desc    Delete invoice
// @route   DELETE /api/invoices/:id
// @access  Private (Admin only)
const deleteInvoice = asyncHandler(async (req, res, next) => {
  const invoice = await Invoice.findById(req.params.id);

  if (!invoice) {
    return next(new AppError('Invoice not found', 404));
  }

  if (invoice.status === 'paid') {
    return next(new AppError('Cannot delete paid invoices', 400));
  }

  // Check for related payments
  const relatedPayments = await Payment.find({ invoice: invoice._id });
  if (relatedPayments.length > 0) {
    return next(new AppError('Cannot delete invoice with associated payments', 400));
  }

  await invoice.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Invoice deleted successfully'
  });
});

module.exports = {
  getInvoices,
  getInvoice,
  createInvoice,
  updateInvoice,
  markInvoiceAsPaid,
  sendInvoiceEmail,
  downloadInvoicePDF,
  getInvoiceStats,
  deleteInvoice
};