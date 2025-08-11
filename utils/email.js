const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs').promises;

class EmailService {
  constructor() {
    this.transporter = this.createTransporter();
  }

  createTransporter() {
    return nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: process.env.EMAIL_PORT,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      tls: {
        rejectUnauthorized: false
      }
    });
  }

  async sendEmail(options) {
    try {
      const mailOptions = {
        from: `${process.env.APP_NAME || 'Rental Management'} <${process.env.EMAIL_FROM}>`,
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
        attachments: options.attachments || []
      };

      const info = await this.transporter.sendMail(mailOptions);
      console.log('Email sent successfully:', info.messageId);
      return info;
    } catch (error) {
      console.error('Email sending failed:', error);
      throw error;
    }
  }

  async sendWelcomeEmail(user) {
    const subject = 'Welcome to Rental Management System';
    const text = `
      Dear ${user.firstName} ${user.lastName},
      
      Welcome to our Rental Management System! 
      
      Your account has been successfully created. You can now:
      - Browse our rental products
      - Make rental reservations
      - Track your orders
      - Manage your profile
      
      If you need any assistance, feel free to contact our support team.
      
      Best regards,
      Rental Management Team
    `;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #007bff; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .footer { padding: 20px; text-align: center; color: #666; }
          .button { display: inline-block; padding: 12px 24px; background-color: #007bff; color: white; text-decoration: none; border-radius: 5px; margin: 20px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Welcome to Rental Management!</h1>
          </div>
          <div class="content">
            <h2>Hello ${user.firstName}!</h2>
            <p>Thank you for joining our rental platform. Your account has been successfully created.</p>
            <p>Here's what you can do now:</p>
            <ul>
              <li>Browse our extensive catalog of rental products</li>
              <li>Make instant reservations online</li>
              <li>Track your rental orders in real-time</li>
              <li>Manage your profile and preferences</li>
            </ul>
            <a href="${process.env.FRONTEND_URL}/login" class="button">Get Started</a>
          </div>
          <div class="footer">
            <p>Need help? Contact us at ${process.env.EMAIL_FROM}</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: user.email,
      subject,
      text,
      html
    });
  }

  async sendRentalConfirmation(rental, customer) {
    const subject = `Rental Confirmation - ${rental.rentalNumber}`;
    const text = `
      Dear ${customer.firstName} ${customer.lastName},
      
      Your rental order ${rental.rentalNumber} has been confirmed!
      
      Rental Details:
      - Order Number: ${rental.rentalNumber}
      - Start Date: ${rental.rentalPeriod.startDate.toLocaleDateString()}
      - End Date: ${rental.rentalPeriod.endDate.toLocaleDateString()}
      - Total Amount: ₹${rental.pricing.totalAmount}
      
      Items Rented:
      ${rental.items.map(item => `- ${item.product.name} (Qty: ${item.quantity})`).join('\n')}
      
      Next Steps:
      - You will receive pickup instructions 24 hours before your rental start date
      - Please have your ID ready for verification
      - Ensure you understand our terms and conditions
      
      Thank you for choosing our rental service!
      
      Best regards,
      Rental Management Team
    `;

    const html = this.generateRentalConfirmationHTML(rental, customer);

    return this.sendEmail({
      to: customer.email,
      subject,
      text,
      html
    });
  }

  generateRentalConfirmationHTML(rental, customer) {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #28a745; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .order-details { background-color: white; padding: 20px; margin: 20px 0; border-radius: 5px; }
          .item-list { background-color: white; padding: 15px; margin: 10px 0; border-left: 4px solid #007bff; }
          .footer { padding: 20px; text-align: center; color: #666; }
          .status-badge { background-color: #28a745; color: white; padding: 5px 10px; border-radius: 3px; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>✅ Rental Confirmed!</h1>
          </div>
          <div class="content">
            <h2>Hello ${customer.firstName}!</h2>
            <p>Great news! Your rental order has been confirmed and is being processed.</p>
            
            <div class="order-details">
              <h3>Order Details</h3>
              <p><strong>Order Number:</strong> ${rental.rentalNumber}</p>
              <p><strong>Status:</strong> <span class="status-badge">Confirmed</span></p>
              <p><strong>Rental Period:</strong> ${rental.rentalPeriod.startDate.toLocaleDateString()} - ${rental.rentalPeriod.endDate.toLocaleDateString()}</p>
              <p><strong>Duration:</strong> ${rental.rentalPeriod.duration.value} ${rental.rentalPeriod.duration.unit}(s)</p>
              <p><strong>Total Amount:</strong> ₹${rental.pricing.totalAmount.toLocaleString()}</p>
            </div>

            <div class="item-list">
              <h3>Rented Items</h3>
              ${rental.items.map(item => `
                <div style="padding: 10px 0; border-bottom: 1px solid #eee;">
                  <strong>${item.product.name}</strong><br>
                  Quantity: ${item.quantity} | Price: ₹${item.totalPrice.toLocaleString()}
                </div>
              `).join('')}
            </div>

            <div style="background-color: #e3f2fd; padding: 15px; margin: 20px 0; border-radius: 5px;">
              <h4>📋 What's Next?</h4>
              <ul>
                <li>We'll send pickup instructions 24 hours before your rental date</li>
                <li>Please have your ID ready for verification</li>
                <li>Review our terms and conditions</li>
              </ul>
            </div>
          </div>
          <div class="footer">
            <p>Questions? Contact us at ${process.env.EMAIL_FROM}</p>
            <p>Track your order: <a href="${process.env.FRONTEND_URL}/rentals/${rental._id}">View Order</a></p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  async sendPickupReminder(rental, customer, daysBeforePickup) {
    const subject = `Pickup Reminder - ${rental.rentalNumber}`;
    const pickupDate = rental.rentalPeriod.startDate.toLocaleDateString();
    
    const text = `
      Dear ${customer.firstName},
      
      This is a reminder that your rental pickup is scheduled for ${pickupDate} (in ${daysBeforePickup} day${daysBeforePickup > 1 ? 's' : ''}).
      
      Order: ${rental.rentalNumber}
      Pickup Date: ${pickupDate}
      
      Please ensure:
      - You have your ID ready
      - You arrive on time for pickup
      - You've reviewed the items and terms
      
      Best regards,
      Rental Management Team
    `;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #ffc107; color: #333; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .reminder-box { background-color: #fff3cd; border: 1px solid #ffeeba; padding: 15px; border-radius: 5px; margin: 20px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🚚 Pickup Reminder</h1>
          </div>
          <div class="content">
            <h2>Hello ${customer.firstName}!</h2>
            <div class="reminder-box">
              <p><strong>Your rental pickup is coming up!</strong></p>
              <p>Order: ${rental.rentalNumber}</p>
              <p>Pickup Date: <strong>${pickupDate}</strong></p>
              <p>In ${daysBeforePickup} day${daysBeforePickup > 1 ? 's' : ''}</p>
            </div>
            <h3>📋 Pickup Checklist:</h3>
            <ul>
              <li>Bring a valid ID for verification</li>
              <li>Arrive on time for your scheduled pickup</li>
              <li>Review items and sign the rental agreement</li>
              <li>Ask any questions you may have</li>
            </ul>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: customer.email,
      subject,
      text,
      html
    });
  }

  async sendReturnReminder(rental, customer, daysBeforeReturn) {
    const subject = `Return Reminder - ${rental.rentalNumber}`;
    const returnDate = rental.rentalPeriod.endDate.toLocaleDateString();
    
    const text = `
      Dear ${customer.firstName},
      
      This is a reminder that your rental return is due on ${returnDate} (in ${daysBeforeReturn} day${daysBeforeReturn > 1 ? 's' : ''}).
      
      Order: ${rental.rentalNumber}
      Return Date: ${returnDate}
      
      Please ensure:
      - Items are clean and in good condition
      - All accessories are included
      - Return on time to avoid late fees
      
      Best regards,
      Rental Management Team
    `;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #17a2b8; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .return-box { background-color: #d1ecf1; border: 1px solid #b3d7e6; padding: 15px; border-radius: 5px; margin: 20px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>↩️ Return Reminder</h1>
          </div>
          <div class="content">
            <h2>Hello ${customer.firstName}!</h2>
            <div class="return-box">
              <p><strong>Your rental return is due soon!</strong></p>
              <p>Order: ${rental.rentalNumber}</p>
              <p>Return Date: <strong>${returnDate}</strong></p>
              <p>In ${daysBeforeReturn} day${daysBeforeReturn > 1 ? 's' : ''}</p>
            </div>
            <h3>📋 Return Checklist:</h3>
            <ul>
              <li>Clean all items thoroughly</li>
              <li>Include all accessories and parts</li>
              <li>Return on time to avoid late fees</li>
              <li>Note any damage for inspection</li>
            </ul>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: customer.email,
      subject,
      text,
      html
    });
  }

  async sendOverdueNotice(rental, customer) {
    const subject = `OVERDUE: Immediate Return Required - ${rental.rentalNumber}`;
    const overdueDate = rental.rentalPeriod.endDate.toLocaleDateString();
    const daysOverdue = Math.ceil((new Date() - rental.rentalPeriod.endDate) / (1000 * 60 * 60 * 24));
    
    const text = `
      URGENT: OVERDUE RENTAL NOTICE
      
      Dear ${customer.firstName},
      
      Your rental ${rental.rentalNumber} is now OVERDUE by ${daysOverdue} day${daysOverdue > 1 ? 's' : ''}.
      Original return date: ${overdueDate}
      
      IMMEDIATE ACTION REQUIRED:
      - Return all rented items immediately
      - Late fees are accruing daily
      - Additional charges may apply
      
      Please contact us immediately to arrange return.
      
      Rental Management Team
      Phone: [Your Phone Number]
    `;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #dc3545; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .urgent-box { background-color: #f8d7da; border: 2px solid #dc3545; padding: 15px; border-radius: 5px; margin: 20px 0; }
          .late-fee-box { background-color: #fff3cd; border: 1px solid #ffeeba; padding: 15px; border-radius: 5px; margin: 20px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>🚨 OVERDUE NOTICE</h1>
          </div>
          <div class="content">
            <h2>URGENT: ${customer.firstName}</h2>
            <div class="urgent-box">
              <h3>Your rental is OVERDUE!</h3>
              <p><strong>Order:</strong> ${rental.rentalNumber}</p>
              <p><strong>Was due:</strong> ${overdueDate}</p>
              <p><strong>Days overdue:</strong> ${daysOverdue}</p>
            </div>
            <div class="late-fee-box">
              <h4>⚠️ Late Fees Applying</h4>
              <p>Late fees are being charged daily until items are returned.</p>
              <p>Additional damage or loss charges may apply.</p>
            </div>
            <h3>🚨 IMMEDIATE ACTION REQUIRED:</h3>
            <ul>
              <li>Return ALL rented items immediately</li>
              <li>Contact us to arrange urgent return</li>
              <li>Minimize additional late fees</li>
            </ul>
            <p><strong>Contact us immediately:</strong> ${process.env.EMAIL_FROM}</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: customer.email,
      subject,
      text,
      html
    });
  }

  async sendPaymentConfirmation(payment, customer) {
    const subject = `Payment Confirmation - ${payment.paymentNumber}`;
    
    const text = `
      Dear ${customer.firstName},
      
      Your payment has been successfully processed.
      
      Payment Details:
      - Payment ID: ${payment.paymentNumber}
      - Amount: ₹${payment.amount}
      - Method: ${payment.method}
      - Date: ${payment.processedAt.toLocaleDateString()}
      
      Thank you for your payment!
      
      Best regards,
      Rental Management Team
    `;

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #28a745; color: white; padding: 20px; text-align: center; }
          .content { padding: 20px; background-color: #f9f9f9; }
          .payment-details { background-color: white; padding: 20px; border-radius: 5px; margin: 20px 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>✅ Payment Confirmed</h1>
          </div>
          <div class="content">
            <h2>Hello ${customer.firstName}!</h2>
            <p>Your payment has been successfully processed.</p>
            <div class="payment-details">
              <h3>Payment Details</h3>
              <p><strong>Payment ID:</strong> ${payment.paymentNumber}</p>
              <p><strong>Amount:</strong> ₹${payment.amount.toLocaleString()}</p>
              <p><strong>Method:</strong> ${payment.method.toUpperCase()}</p>
              <p><strong>Date:</strong> ${payment.processedAt.toLocaleDateString()}</p>
              <p><strong>Status:</strong> Completed</p>
            </div>
            <p>Thank you for your prompt payment!</p>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.sendEmail({
      to: customer.email,
      subject,
      text,
      html
    });
  }

  async sendInvoice(invoice, customer) {
    const subject = `Invoice ${invoice.invoiceNumber} - Payment Due`;
    
    const text = `
      Dear ${customer.firstName},
      
      Please find your invoice details below:
      
      Invoice: ${invoice.invoiceNumber}
      Due Date: ${invoice.dueDate.toLocaleDateString()}
      Amount: ₹${invoice.amounts.total}
      
      Please make payment by the due date to avoid late fees.
      
      Best regards,
      Rental Management Team
    `;

    const html = this.generateInvoiceHTML(invoice, customer);

    return this.sendEmail({
      to: customer.email,
      subject,
      text,
      html
    });
  }

  generateInvoiceHTML(invoice, customer) {
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.4; color: #333; margin: 0; padding: 0; }
          .invoice-container { max-width: 700px; margin: 0 auto; padding: 20px; }
          .header { background-color: #007bff; color: white; padding: 30px; text-align: center; }
          .invoice-details { display: flex; justify-content: space-between; margin: 20px 0; }
          .company-info, .customer-info { flex: 1; }
          .invoice-table { width: 100%; border-collapse: collapse; margin: 20px 0; }
          .invoice-table th, .invoice-table td { border: 1px solid #ddd; padding: 12px; text-align: left; }
          .invoice-table th { background-color: #f8f9fa; font-weight: bold; }
          .totals { margin-top: 20px; }
          .total-row { display: flex; justify-content: space-between; padding: 5px 0; }
          .final-total { border-top: 2px solid #007bff; font-weight: bold; font-size: 18px; color: #007bff; }
          .payment-info { background-color: #e3f2fd; padding: 20px; margin: 20px 0; border-radius: 5px; }
        </style>
      </head>
      <body>
        <div class="invoice-container">
          <div class="header">
            <h1>INVOICE</h1>
            <h2>${invoice.invoiceNumber}</h2>
          </div>
          
          <div class="invoice-details">
            <div class="company-info">
              <h3>From:</h3>
              <p><strong>Rental Management System</strong><br>
              [Your Address]<br>
              [City, State, ZIP]<br>
              Phone: [Your Phone]<br>
              Email: ${process.env.EMAIL_FROM}</p>
            </div>
            <div class="customer-info">
              <h3>To:</h3>
              <p><strong>${invoice.billing.customerName}</strong><br>
              ${invoice.billing.billingAddress?.street || ''}<br>
              ${invoice.billing.billingAddress?.city || ''}, ${invoice.billing.billingAddress?.state || ''}<br>
              ${invoice.billing.billingAddress?.zipCode || ''}<br>
              Email: ${invoice.billing.customerEmail}</p>
            </div>
          </div>
          
          <div style="display: flex; justify-content: space-between; margin: 20px 0;">
            <div>
              <p><strong>Issue Date:</strong> ${invoice.issueDate.toLocaleDateString()}</p>
              <p><strong>Due Date:</strong> ${invoice.dueDate.toLocaleDateString()}</p>
            </div>
            <div>
              <p><strong>Payment Terms:</strong> ${invoice.paymentTerms.replace('_', ' ').toUpperCase()}</p>
              <p><strong>Currency:</strong> ${invoice.currency}</p>
            </div>
          </div>

          <table class="invoice-table">
            <thead>
              <tr>
                <th>Description</th>
                <th>Quantity</th>
                <th>Unit Price</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              ${invoice.items.map(item => `
                <tr>
                  <td>${item.description}</td>
                  <td>${item.quantity}</td>
                  <td>₹${item.unitPrice.toLocaleString()}</td>
                  <td>₹${item.totalPrice.toLocaleString()}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="totals">
            <div class="total-row">
              <span>Subtotal:</span>
              <span>₹${invoice.amounts.subtotal.toLocaleString()}</span>
            </div>
            ${invoice.amounts.discount.amount > 0 ? `
            <div class="total-row">
              <span>Discount:</span>
              <span>-₹${invoice.amounts.discount.amount.toLocaleString()}</span>
            </div>
            ` : ''}
            <div class="total-row">
              <span>Tax (${invoice.amounts.tax.type}):</span>
              <span>₹${invoice.amounts.tax.amount.toLocaleString()}</span>
            </div>
            <div class="total-row final-total">
              <span>TOTAL:</span>
              <span>₹${invoice.amounts.total.toLocaleString()}</span>
            </div>
          </div>

          <div class="payment-info">
            <h3>💳 Payment Information</h3>
            <p>Please make payment by <strong>${invoice.dueDate.toLocaleDateString()}</strong></p>
            <p>Payment methods accepted: Card, Bank Transfer, UPI, Cash</p>
            <p>For online payment: <a href="${process.env.FRONTEND_URL}/invoice/${invoice._id}/pay">Pay Now</a></p>
          </div>

          ${invoice.notes ? `
          <div style="margin: 20px 0; padding: 15px; background-color: #f8f9fa; border-radius: 5px;">
            <h4>Notes:</h4>
            <p>${invoice.notes}</p>
          </div>
          ` : ''}
        </div>
      </body>
      </html>
    `;
  }
}

module.exports = new EmailService();