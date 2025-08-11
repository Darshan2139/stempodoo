const Razorpay = require('razorpay');

// Initialize Razorpay instance only if credentials are provided
let razorpay = null;

if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
  razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET
  });
} else {
  console.warn('Razorpay credentials not found. Payment functionality will be disabled.');
}

// Create order for payment
const createOrder = async (amount, currency = 'INR', receipt = null) => {
  try {
    if (!razorpay) {
      throw new Error('Razorpay not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET environment variables.');
    }
    
    const options = {
      amount: amount * 100, // amount in smallest currency unit (paise)
      currency: currency,
      receipt: receipt || `receipt_${Date.now()}`
    };

    const order = await razorpay.orders.create(options);
    return order;
  } catch (error) {
    throw new Error(`Payment order creation failed: ${error.message}`);
  }
};

// Verify payment signature
const verifyPayment = (orderId, paymentId, signature) => {
  const crypto = require('crypto');
  
  const generated_signature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(orderId + '|' + paymentId)
    .digest('hex');

  return generated_signature === signature;
};

// Capture payment
const capturePayment = async (paymentId, amount, currency = 'INR') => {
  try {
    if (!razorpay) {
      throw new Error('Razorpay not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET environment variables.');
    }
    
    const payment = await razorpay.payments.capture(paymentId, amount * 100, currency);
    return payment;
  } catch (error) {
    throw new Error(`Payment capture failed: ${error.message}`);
  }
};

// Get payment details
const getPayment = async (paymentId) => {
  try {
    if (!razorpay) {
      throw new Error('Razorpay not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET environment variables.');
    }
    
    const payment = await razorpay.payments.fetch(paymentId);
    return payment;
  } catch (error) {
    throw new Error(`Failed to fetch payment details: ${error.message}`);
  }
};

// Refund payment
const refundPayment = async (paymentId, amount = null, notes = {}) => {
  try {
    if (!razorpay) {
      throw new Error('Razorpay not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET environment variables.');
    }
    
    const refundOptions = {
      notes: notes
    };
    
    if (amount) {
      refundOptions.amount = amount * 100; // amount in paise
    }

    const refund = await razorpay.payments.refund(paymentId, refundOptions);
    return refund;
  } catch (error) {
    throw new Error(`Payment refund failed: ${error.message}`);
  }
};

module.exports = {
  razorpay,
  createOrder,
  verifyPayment,
  capturePayment,
  getPayment,
  refundPayment
};