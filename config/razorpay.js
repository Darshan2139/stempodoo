const Razorpay = require('razorpay');

// Initialize Razorpay instance
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

// Create order for payment
const createOrder = async (amount, currency = 'INR', receipt = null) => {
  try {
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
    const payment = await razorpay.payments.capture(paymentId, amount * 100, currency);
    return payment;
  } catch (error) {
    throw new Error(`Payment capture failed: ${error.message}`);
  }
};

// Get payment details
const getPayment = async (paymentId) => {
  try {
    const payment = await razorpay.payments.fetch(paymentId);
    return payment;
  } catch (error) {
    throw new Error(`Failed to fetch payment details: ${error.message}`);
  }
};

// Refund payment
const refundPayment = async (paymentId, amount = null, notes = {}) => {
  try {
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