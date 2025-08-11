const cron = require('node-cron');
const moment = require('moment');
const Rental = require('../models/Rental');
const Notification = require('../models/Notification');
const emailService = require('../utils/email');
const { calculateLateFees } = require('../utils/helpers');

class CronJobService {
  constructor() {
    this.jobs = new Map();
  }

  // Start all cron jobs
  startReminderJobs() {
    console.log('🕐 Starting cron jobs...');
    
    // Run every hour to check for reminders
    this.scheduleJob('pickup-reminders', '0 * * * *', this.sendPickupReminders.bind(this));
    
    // Run every hour to check for return reminders
    this.scheduleJob('return-reminders', '0 * * * *', this.sendReturnReminders.bind(this));
    
    // Run daily at 9 AM to check for overdue rentals
    this.scheduleJob('overdue-checks', '0 9 * * *', this.checkOverdueRentals.bind(this));
    
    // Run daily at 10 AM to process notifications
    this.scheduleJob('process-notifications', '0 10 * * *', this.processScheduledNotifications.bind(this));
    
    // Run daily at 11 PM to cleanup old notifications
    this.scheduleJob('cleanup-notifications', '0 23 * * *', this.cleanupOldNotifications.bind(this));
    
    // Run every 5 minutes to retry failed notifications
    this.scheduleJob('retry-notifications', '*/5 * * * *', this.retryFailedNotifications.bind(this));
    
    console.log('✅ All cron jobs started successfully');
  }

  // Helper method to schedule a job
  scheduleJob(name, schedule, task) {
    try {
      const job = cron.schedule(schedule, async () => {
        console.log(`📅 Running job: ${name} at ${new Date().toISOString()}`);
        try {
          await task();
          console.log(`✅ Job completed: ${name}`);
        } catch (error) {
          console.error(`❌ Job failed: ${name}`, error);
        }
      }, {
        scheduled: true,
        timezone: 'Asia/Kolkata'
      });
      
      this.jobs.set(name, job);
      console.log(`📝 Scheduled job: ${name} with schedule: ${schedule}`);
    } catch (error) {
      console.error(`Failed to schedule job: ${name}`, error);
    }
  }

  // Send pickup reminders
  async sendPickupReminders() {
    try {
      // Find rentals with pickup dates in the next 24-48 hours that haven't been reminded
      const reminderDate = moment().add(1, 'day');
      
      const rentalsNeedingReminders = await Rental.find({
        status: 'confirmed',
        'rentalPeriod.startDate': {
          $gte: reminderDate.startOf('day').toDate(),
          $lte: reminderDate.endOf('day').toDate()
        },
        'reminders.pickupSent': { $ne: true }
      }).populate('customer');

      console.log(`📬 Found ${rentalsNeedingReminders.length} rentals needing pickup reminders`);

      for (const rental of rentalsNeedingReminders) {
        try {
          // Create notification
          await Notification.createPickupReminder(rental, 1, 'email');
          
          // Send email
          await emailService.sendPickupReminder(rental, rental.customer, 1);
          
          // Mark as reminded
          rental.reminders.pickupSent = true;
          await rental.save();
          
          console.log(`📧 Sent pickup reminder for rental: ${rental.rentalNumber}`);
        } catch (error) {
          console.error(`Failed to send pickup reminder for rental: ${rental.rentalNumber}`, error);
        }
      }
    } catch (error) {
      console.error('Error in sendPickupReminders:', error);
    }
  }

  // Send return reminders
  async sendReturnReminders() {
    try {
      // Find rentals with return dates in the next 24-48 hours that haven't been reminded
      const reminderDate = moment().add(1, 'day');
      
      const rentalsNeedingReminders = await Rental.find({
        status: 'picked_up',
        'rentalPeriod.endDate': {
          $gte: reminderDate.startOf('day').toDate(),
          $lte: reminderDate.endOf('day').toDate()
        },
        'reminders.returnSent': { $ne: true }
      }).populate('customer');

      console.log(`📬 Found ${rentalsNeedingReminders.length} rentals needing return reminders`);

      for (const rental of rentalsNeedingReminders) {
        try {
          // Create notification
          await Notification.createReturnReminder(rental, 1, 'email');
          
          // Send email
          await emailService.sendReturnReminder(rental, rental.customer, 1);
          
          // Mark as reminded
          rental.reminders.returnSent = true;
          await rental.save();
          
          console.log(`📧 Sent return reminder for rental: ${rental.rentalNumber}`);
        } catch (error) {
          console.error(`Failed to send return reminder for rental: ${rental.rentalNumber}`, error);
        }
      }
    } catch (error) {
      console.error('Error in sendReturnReminders:', error);
    }
  }

  // Check for overdue rentals and send notices
  async checkOverdueRentals() {
    try {
      const now = new Date();
      
      // Find rentals that are overdue
      const overdueRentals = await Rental.find({
        status: 'picked_up',
        'rentalPeriod.endDate': { $lt: now }
      }).populate('customer');

      console.log(`⏰ Found ${overdueRentals.length} overdue rentals`);

      for (const rental of overdueRentals) {
        try {
          // Update rental status to overdue
          rental.status = 'overdue';
          
          // Calculate and add late charges
          const daysOverdue = Math.ceil((now - rental.rentalPeriod.endDate) / (1000 * 60 * 60 * 24));
          const lateCharges = calculateLateFees(rental.pricing.subtotal, daysOverdue);
          
          rental.pricing.lateCharges = lateCharges;
          await rental.save();
          
          // Send overdue notice if not already sent recently
          const recentOverdueNotice = await Notification.findOne({
            recipient: rental.customer._id,
            type: 'overdue_notice',
            'metadata.rental': rental._id,
            createdAt: { $gte: moment().subtract(1, 'day').toDate() }
          });

          if (!recentOverdueNotice) {
            // Create notification
            await Notification.createOverdueNotice(rental, 'email');
            
            // Send email
            await emailService.sendOverdueNotice(rental, rental.customer);
            
            // Mark as reminded
            rental.reminders.overdueSent = true;
            await rental.save();
            
            console.log(`🚨 Sent overdue notice for rental: ${rental.rentalNumber} (${daysOverdue} days overdue)`);
          }
        } catch (error) {
          console.error(`Failed to process overdue rental: ${rental.rentalNumber}`, error);
        }
      }
    } catch (error) {
      console.error('Error in checkOverdueRentals:', error);
    }
  }

  // Process scheduled notifications
  async processScheduledNotifications() {
    try {
      const pendingNotifications = await Notification.getPendingNotifications();
      
      console.log(`📨 Processing ${pendingNotifications.length} scheduled notifications`);

      for (const notification of pendingNotifications) {
        try {
          if (notification.channel === 'email') {
            await this.sendEmailNotification(notification);
          } else if (notification.channel === 'sms') {
            await this.sendSMSNotification(notification);
          }
          
          await notification.markAsSent();
          console.log(`✅ Processed notification: ${notification._id}`);
        } catch (error) {
          await notification.markAsFailed(error.message);
          console.error(`❌ Failed to process notification: ${notification._id}`, error);
        }
      }
    } catch (error) {
      console.error('Error in processScheduledNotifications:', error);
    }
  }

  // Send email notification
  async sendEmailNotification(notification) {
    await emailService.sendEmail({
      to: notification.recipient.email,
      subject: notification.subject,
      text: notification.message,
      html: notification.htmlContent || notification.message,
      attachments: notification.attachments
    });
  }

  // Send SMS notification (placeholder - implement with your SMS provider)
  async sendSMSNotification(notification) {
    // Implement SMS sending logic here
    console.log(`📱 SMS notification sent to ${notification.recipient.phone}: ${notification.message}`);
  }

  // Retry failed notifications
  async retryFailedNotifications() {
    try {
      const failedNotifications = await Notification.getRetryableNotifications();
      
      if (failedNotifications.length > 0) {
        console.log(`🔄 Retrying ${failedNotifications.length} failed notifications`);
      }

      for (const notification of failedNotifications) {
        try {
          await notification.retry();
          
          if (notification.channel === 'email') {
            await this.sendEmailNotification(notification);
          } else if (notification.channel === 'sms') {
            await this.sendSMSNotification(notification);
          }
          
          await notification.markAsSent();
          console.log(`✅ Retry successful for notification: ${notification._id}`);
        } catch (error) {
          await notification.markAsFailed(error.message);
          console.error(`❌ Retry failed for notification: ${notification._id}`, error);
        }
      }
    } catch (error) {
      console.error('Error in retryFailedNotifications:', error);
    }
  }

  // Cleanup old notifications
  async cleanupOldNotifications() {
    try {
      const thirtyDaysAgo = moment().subtract(30, 'days').toDate();
      
      // Delete old notifications that are sent/delivered/read
      const result = await Notification.deleteMany({
        status: { $in: ['sent', 'delivered', 'read'] },
        createdAt: { $lt: thirtyDaysAgo }
      });
      
      console.log(`🧹 Cleaned up ${result.deletedCount} old notifications`);

      // Delete old failed notifications (older than 7 days)
      const sevenDaysAgo = moment().subtract(7, 'days').toDate();
      const failedResult = await Notification.deleteMany({
        status: 'failed',
        createdAt: { $lt: sevenDaysAgo }
      });
      
      console.log(`🧹 Cleaned up ${failedResult.deletedCount} old failed notifications`);
    } catch (error) {
      console.error('Error in cleanupOldNotifications:', error);
    }
  }

  // Stop a specific job
  stopJob(jobName) {
    const job = this.jobs.get(jobName);
    if (job) {
      job.stop();
      this.jobs.delete(jobName);
      console.log(`⏹️ Stopped job: ${jobName}`);
    }
  }

  // Stop all jobs
  stopAllJobs() {
    this.jobs.forEach((job, name) => {
      job.stop();
      console.log(`⏹️ Stopped job: ${name}`);
    });
    this.jobs.clear();
    console.log('⏹️ All cron jobs stopped');
  }

  // Get job status
  getJobStatus() {
    const status = {};
    this.jobs.forEach((job, name) => {
      status[name] = {
        running: job.running,
        scheduled: job.scheduled
      };
    });
    return status;
  }

  // Manual trigger for testing
  async manualTrigger(jobName) {
    console.log(`🔧 Manually triggering job: ${jobName}`);
    
    switch (jobName) {
      case 'pickup-reminders':
        await this.sendPickupReminders();
        break;
      case 'return-reminders':
        await this.sendReturnReminders();
        break;
      case 'overdue-checks':
        await this.checkOverdueRentals();
        break;
      case 'process-notifications':
        await this.processScheduledNotifications();
        break;
      case 'cleanup-notifications':
        await this.cleanupOldNotifications();
        break;
      case 'retry-notifications':
        await this.retryFailedNotifications();
        break;
      default:
        throw new Error(`Unknown job: ${jobName}`);
    }
    
    console.log(`✅ Manual trigger completed: ${jobName}`);
  }
}

// Export singleton instance
module.exports = new CronJobService();