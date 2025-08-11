const Payment = require('../models/Payment');
const Rental = require('../models/Rental');
const Invoice = require('../models/Invoice');
const Notification = require('../models/Notification');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { buildQuery, buildSort, getPaginationData } = require('../utils/helpers');
const razorpay = require('../config/razorpay');
const crypto = require('crypto');
const emailService = require('../utils/email');

// @desc    Get user payments
// @route   GET /api/payments
// @access  Private
const getPayments = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  let query = buildQuery(req.query);
  
  // If not admin/staff, only show user's own payments
  if (!['admin', 'staff'].includes(req.user.role)) {
    query.customer = req.user._id;
  }

  const sort = buildSort(req.query.sortBy || 'createdAt', req.query.sortOrder || 'desc');

  const payments = await Payment.find(query)
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .populate('customer', 'firstName lastName email')
    .populate('rental', 'rentalNumber')
    .populate('invoice', 'invoiceNumber');

  const total = await Payment.countDocuments(query);
  const pagination = getPaginationData(page, limit, total);

  res.status(200).json({
    success: true,
    data: payments,
    pagination
  });
});

// @desc    Get single payment
// @route   GET /api/payments/:id
// @access  Private
const getPayment = asyncHandler(async (req, res, next) => {
  const payment = await Payment.findById(req.params.id)
    .populate('customer', 'firstName lastName email phone')
    .populate('rental', 'rentalNumber rentalPeriod pricing')
    .populate('invoice', 'invoiceNumber amounts')
    .populate('createdBy', 'firstName lastName')
    .populate('processedBy', 'firstName lastName');

  if (!payment) {
    return next(new AppError('Payment not found', 404));
  }

  // Check access rights
  const isOwner = payment.customer._id.toString() === req.user._id.toString();
  const isStaff = ['admin', 'staff'].includes(req.user.role);

  if (!isOwner && !isStaff) {
    return next(new AppError('Not authorized to view this payment', 403));
  }

  res.status(200).json({
    success: true,
    data: payment
  });
});

// @desc    Create Razorpay order
// @route   POST /api/payments/create-order
// @access  Private
const createPaymentOrder = asyncHandler(async (req, res, next) => {
  const { rentalId, invoiceId, amount, currency = 'INR' } = req.body;

  if (!rentalId && !invoiceId) {
    return next(new AppError('Either rental ID or invoice ID is required', 400));
  }

  if (!amount || amount <= 0) {
    return next(new AppError('Valid amount is required', 400));
  }

  let rental, invoice;
  
  if (rentalId) {
    rental = await Rental.findById(rentalId);
    if (!rental) {
      return next(new AppError('Rental not found', 404));
    }
    
    // Check if user owns this rental
    if (rental.customer.toString() !== req.user._id.toString() && !['admin', 'staff'].includes(req.user.role)) {
      return next(new AppError('Not authorized for this rental', 403));
    }
  }

  if (invoiceId) {
    invoice = await Invoice.findById(invoiceId);
    if (!invoice) {
      return next(new AppError('Invoice not found', 404));
    }
    
    // Check if user owns this invoice
    if (invoice.customer.toString() !== req.user._id.toString() && !['admin', 'staff'].includes(req.user.role)) {
      return next(new AppError('Not authorized for this invoice', 403));
    }
  }

  try {
    // Create Razorpay order
    const orderOptions = {
      amount: Math.round(amount * 100), // Amount in paise
      currency: currency,
      receipt: `receipt_${Date.now()}_${req.user._id}`,
      notes: {
        customerId: req.user._id.toString(),
        rentalId: rentalId || null,
        invoiceId: invoiceId || null
      }
    };

    const razorpayOrder = await razorpay.orders.create(orderOptions);

    // Create payment record in pending state
    const paymentData = {
      customer: req.user._id,
      amount: amount,
      currency: currency,
      method: 'razorpay',
      status: 'pending',
      razorpay: {
        orderId: razorpayOrder.id
      },
      createdBy: req.user._id
    };

    if (rental) paymentData.rental = rental._id;
    if (invoice) paymentData.invoice = invoice._id;

    const payment = await Payment.create(paymentData);

    res.status(201).json({
      success: true,
      data: {
        orderId: razorpayOrder.id,
        amount: amount,
        currency: currency,
        key: process.env.RAZORPAY_KEY_ID,
        paymentId: payment._id
      }
    });
  } catch (error) {
    console.error('Razorpay order creation failed:', error);
    return next(new AppError('Failed to create payment order', 500));
  }
});

// @desc    Verify Razorpay payment
// @route   POST /api/payments/verify
// @access  Private
const verifyPayment = asyncHandler(async (req, res, next) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, paymentId } = req.body;

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !paymentId) {
    return next(new AppError('Missing required payment verification data', 400));
  }

  const payment = await Payment.findById(paymentId)
    .populate('customer', 'firstName lastName email')
    .populate('rental', 'rentalNumber')
    .populate('invoice', 'invoiceNumber');

  if (!payment) {
    return next(new AppError('Payment record not found', 404));
  }

  // Verify signature
  const body = razorpay_order_id + '|' + razorpay_payment_id;
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(body.toString())
    .digest('hex');

  if (expectedSignature !== razorpay_signature) {
    await payment.markAsFailed('Invalid signature verification');
    return next(new AppError('Payment verification failed', 400));
  }

  try {
    // Fetch payment details from Razorpay
    const razorpayPayment = await razorpay.payments.fetch(razorpay_payment_id);

    // Update payment record
    payment.razorpay.paymentId = razorpay_payment_id;
    payment.razorpay.signature = razorpay_signature;
    payment.transactionId = razorpayPayment.acquirer_data?.rrn || razorpay_payment_id;
    payment.gatewayResponse = razorpayPayment;

    // Set payment method based on Razorpay response
    if (razorpayPayment.method === 'card') {
      payment.method = 'card';
      payment.card = {
        last4: razorpayPayment.card?.last4,
        brand: razorpayPayment.card?.network,
        expiryMonth: razorpayPayment.card?.exp_month,
        expiryYear: razorpayPayment.card?.exp_year
      };
    } else if (razorpayPayment.method === 'upi') {
      payment.method = 'upi';
      payment.upi = {
        vpa: razorpayPayment.vpa,
        transactionId: razorpayPayment.acquirer_data?.upi_transaction_id
      };
    } else {
      payment.method = razorpayPayment.method;
    }

    // Calculate and set fees
    payment.fees.gateway = razorpayPayment.fee || 0;
    payment.fees.total = payment.fees.gateway + payment.fees.processing;

    await payment.markAsCompleted(razorpay_payment_id, razorpayPayment);

    // Update related rental or invoice
    if (payment.rental) {
      const rental = await Rental.findById(payment.rental);
      if (rental && rental.status === 'quotation') {
        rental.status = 'confirmed';
        rental.confirmedAt = new Date();
        await rental.save();
      }
    }

    if (payment.invoice) {
      const invoice = await Invoice.findById(payment.invoice);
      if (invoice && invoice.status !== 'paid') {
        invoice.status = 'paid';
        invoice.paidAt = new Date();
        invoice.paidAmount = payment.amount;
        await invoice.save();
      }
    }

    // Send payment confirmation email
    try {
      await emailService.sendPaymentConfirmation(payment, payment.customer);
      await Notification.create({
        recipient: payment.customer._id,
        type: 'payment_confirmation',
        channel: 'email',
        subject: `Payment Confirmation - ${payment.paymentNumber}`,
        message: `Your payment of ₹${payment.amount} has been successfully processed.`,
        metadata: { payment: payment._id }
      });
    } catch (error) {
      console.error('Failed to send payment confirmation:', error);
    }

    res.status(200).json({
      success: true,
      message: 'Payment verified and processed successfully',
      data: {
        paymentId: payment._id,
        paymentNumber: payment.paymentNumber,
        amount: payment.amount,
        status: payment.status
      }
    });
  } catch (error) {
    console.error('Payment verification error:', error);
    await payment.markAsFailed(error.message);
    return next(new AppError('Payment processing failed', 500));
  }
});

// @desc    Process cash payment
// @route   POST /api/payments/cash
// @access  Private (Staff only)
const processCashPayment = asyncHandler(async (req, res, next) => {
  const { rentalId, invoiceId, amount, notes } = req.body;

  if (!rentalId && !invoiceId) {
    return next(new AppError('Either rental ID or invoice ID is required', 400));
  }

  if (!amount || amount <= 0) {
    return next(new AppError('Valid amount is required', 400));
  }

  let rental, invoice, customer;

  if (rentalId) {
    rental = await Rental.findById(rentalId).populate('customer');
    if (!rental) {
      return next(new AppError('Rental not found', 404));
    }
    customer = rental.customer;
  }

  if (invoiceId) {
    invoice = await Invoice.findById(invoiceId).populate('customer');
    if (!invoice) {
      return next(new AppError('Invoice not found', 404));
    }
    customer = invoice.customer;
  }

  const paymentData = {
    customer: customer._id,
    amount: amount,
    method: 'cash',
    status: 'completed',
    processedAt: new Date(),
    notes: notes,
    createdBy: req.user._id,
    processedBy: req.user._id
  };

  if (rental) paymentData.rental = rental._id;
  if (invoice) paymentData.invoice = invoice._id;

  const payment = await Payment.create(paymentData);

  // Update related records
  if (rental && rental.status === 'quotation') {
    rental.status = 'confirmed';
    rental.confirmedAt = new Date();
    await rental.save();
  }

  if (invoice && invoice.status !== 'paid') {
    invoice.status = 'paid';
    invoice.paidAt = new Date();
    invoice.paidAmount = payment.amount;
    await invoice.save();
  }

  res.status(201).json({
    success: true,
    message: 'Cash payment processed successfully',
    data: payment
  });
});

// @desc    Process refund
// @route   POST /api/payments/:id/refund
// @access  Private (Staff only)
const processRefund = asyncHandler(async (req, res, next) => {
  const payment = await Payment.findById(req.params.id);

  if (!payment) {
    return next(new AppError('Payment not found', 404));
  }

  if (!payment.isRefundable) {
    return next(new AppError('Payment is not refundable', 400));
  }

  const { amount, reason } = req.body;
  const refundAmount = amount || payment.refundableAmount;

  if (refundAmount <= 0 || refundAmount > payment.refundableAmount) {
    return next(new AppError('Invalid refund amount', 400));
  }

  try {
    let refundResponse = null;

    // Process refund based on payment method
    if (payment.method === 'razorpay' && payment.razorpay.paymentId) {
      // Process Razorpay refund
      refundResponse = await razorpay.payments.refund(payment.razorpay.paymentId, {
        amount: Math.round(refundAmount * 100), // Amount in paise
        notes: {
          reason: reason || 'Customer refund request',
          processedBy: req.user._id.toString()
        }
      });
    }

    // Update payment record
    await payment.processRefund(refundAmount, reason);

    // Create refund payment record
    const refundPaymentData = {
      customer: payment.customer,
      rental: payment.rental,
      invoice: payment.invoice,
      amount: refundAmount,
      method: payment.method,
      type: 'refund',
      status: 'completed',
      processedAt: new Date(),
      refundReason: reason,
      createdBy: req.user._id,
      processedBy: req.user._id,
      gatewayResponse: refundResponse
    };

    if (refundResponse) {
      refundPaymentData.transactionId = refundResponse.id;
    }

    const refundPayment = await Payment.create(refundPaymentData);

    res.status(200).json({
      success: true,
      message: 'Refund processed successfully',
      data: {
        originalPayment: payment,
        refundPayment: refundPayment,
        refundAmount: refundAmount
      }
    });
  } catch (error) {
    console.error('Refund processing error:', error);
    return next(new AppError('Failed to process refund', 500));
  }
});

// @desc    Get payment statistics
// @route   GET /api/payments/stats
// @access  Private (Staff only)
const getPaymentStats = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  
  const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const end = endDate ? new Date(endDate) : new Date();

  const stats = await Payment.getStatistics(start, end);
  const methodBreakdown = await Payment.getPaymentMethodBreakdown(start, end);
  const dailyTrends = await Payment.getDailyPaymentTrends(start, end);

  res.status(200).json({
    success: true,
    data: {
      statistics: stats,
      methodBreakdown: methodBreakdown,
      dailyTrends: dailyTrends
    }
  });
});

// @desc    Webhook for Razorpay payment updates
// @route   POST /api/payments/webhook
// @access  Public (but verified)
const razorpayWebhook = asyncHandler(async (req, res, next) => {
  const signature = req.headers['x-razorpay-signature'];
  const body = JSON.stringify(req.body);

  // Verify webhook signature
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET)
    .update(body)
    .digest('hex');

  if (signature !== expectedSignature) {
    return next(new AppError('Invalid webhook signature', 400));
  }

  const event = req.body.event;
  const paymentData = req.body.payload.payment.entity;

  try {
    switch (event) {
      case 'payment.captured':
        // Handle successful payment capture
        const payment = await Payment.findOne({ 'razorpay.orderId': paymentData.order_id });
        if (payment && payment.status === 'pending') {
          await payment.markAsCompleted(paymentData.id, paymentData);
        }
        break;

      case 'payment.failed':
        // Handle failed payment
        const failedPayment = await Payment.findOne({ 'razorpay.orderId': paymentData.order_id });
        if (failedPayment && failedPayment.status === 'pending') {
          await failedPayment.markAsFailed(paymentData.error_description || 'Payment failed');
        }
        break;

      default:
        console.log(`Unhandled webhook event: ${event}`);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Webhook processing error:', error);
    res.status(500).json({ success: false, error: 'Webhook processing failed' });
  }
});

module.exports = {
  getPayments,
  getPayment,
  createPaymentOrder,
  verifyPayment,
  processCashPayment,
  processRefund,
  getPaymentStats,
  razorpayWebhook
};