const express = require('express');
const Notification = require('../models/Notification');
const { protect, authorize } = require('../middleware/auth');
const { validateNotification, validateObjectId, validatePagination } = require('../middleware/validation');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { buildQuery, buildSort, getPaginationData } = require('../utils/helpers');

const router = express.Router();

// @desc    Get user notifications
// @route   GET /api/notifications
// @access  Private
const getNotifications = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const skip = (page - 1) * limit;

  let query = buildQuery(req.query);
  
  // If not admin/staff, only show user's own notifications
  if (!['admin', 'staff'].includes(req.user.role)) {
    query.recipient = req.user._id;
  }

  const sort = buildSort(req.query.sortBy || 'createdAt', req.query.sortOrder || 'desc');

  const notifications = await Notification.find(query)
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .populate('recipient', 'firstName lastName email')
    .populate('metadata.rental', 'rentalNumber')
    .populate('metadata.invoice', 'invoiceNumber')
    .populate('metadata.payment', 'paymentNumber');

  const total = await Notification.countDocuments(query);
  const pagination = getPaginationData(page, limit, total);

  // Count unread notifications
  const unreadCount = await Notification.countDocuments({
    recipient: req.user._id,
    status: { $in: ['sent', 'delivered'] }
  });

  res.status(200).json({
    success: true,
    data: notifications,
    pagination,
    unreadCount
  });
});

// @desc    Get single notification
// @route   GET /api/notifications/:id
// @access  Private
const getNotification = asyncHandler(async (req, res, next) => {
  const notification = await Notification.findById(req.params.id)
    .populate('recipient', 'firstName lastName email')
    .populate('metadata.rental', 'rentalNumber rentalPeriod')
    .populate('metadata.invoice', 'invoiceNumber amounts')
    .populate('metadata.payment', 'paymentNumber amount');

  if (!notification) {
    return next(new AppError('Notification not found', 404));
  }

  // Check access rights
  const isOwner = notification.recipient._id.toString() === req.user._id.toString();
  const isEnduser = req.user.role === 'enduser';

  if (!isOwner && !isEnduser) {
    return next(new AppError('Not authorized to view this notification', 403));
  }

  // Mark as read if it's the recipient viewing it
  if (isOwner && ['sent', 'delivered'].includes(notification.status)) {
    await notification.markAsRead();
  }

  res.status(200).json({
    success: true,
    data: notification
  });
});

// @desc    Create notification
// @route   POST /api/notifications
// @access  Private (Staff only)
const createNotification = asyncHandler(async (req, res) => {
  req.body.createdBy = req.user._id;
  
  const notification = await Notification.create(req.body);
  
  await notification.populate('recipient', 'firstName lastName email');

  res.status(201).json({
    success: true,
    message: 'Notification created successfully',
    data: notification
  });
});

// @desc    Mark notification as read
// @route   PUT /api/notifications/:id/read
// @access  Private
const markAsRead = asyncHandler(async (req, res, next) => {
  const notification = await Notification.findById(req.params.id);

  if (!notification) {
    return next(new AppError('Notification not found', 404));
  }

  // Check if user is the recipient
  if (notification.recipient.toString() !== req.user._id.toString()) {
    return next(new AppError('Not authorized to modify this notification', 403));
  }

  await notification.markAsRead();

  res.status(200).json({
    success: true,
    message: 'Notification marked as read'
  });
});

// @desc    Mark all notifications as read
// @route   PUT /api/notifications/read-all
// @access  Private
const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    {
      recipient: req.user._id,
      status: { $in: ['sent', 'delivered'] }
    },
    {
      status: 'read',
      readAt: new Date()
    }
  );

  res.status(200).json({
    success: true,
    message: 'All notifications marked as read'
  });
});

// @desc    Delete notification
// @route   DELETE /api/notifications/:id
// @access  Private
const deleteNotification = asyncHandler(async (req, res, next) => {
  const notification = await Notification.findById(req.params.id);

  if (!notification) {
    return next(new AppError('Notification not found', 404));
  }

  // Check access rights
  const isOwner = notification.recipient.toString() === req.user._id.toString();
  const isEnduser = req.user.role === 'enduser';

  if (!isOwner && !isEnduser) {
    return next(new AppError('Not authorized to delete this notification', 403));
  }

  await notification.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Notification deleted successfully'
  });
});

// @desc    Get notification statistics
// @route   GET /api/notifications/stats
// @access  Private (Staff only)
const getNotificationStats = asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  
  const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const end = endDate ? new Date(endDate) : new Date();

  const stats = await Notification.getStatistics(start, end);

  res.status(200).json({
    success: true,
    data: stats
  });
});

// @desc    Resend failed notification
// @route   POST /api/notifications/:id/resend
// @access  Private (Staff only)
const resendNotification = asyncHandler(async (req, res, next) => {
  const notification = await Notification.findById(req.params.id);

  if (!notification) {
    return next(new AppError('Notification not found', 404));
  }

  if (!notification.canRetry) {
    return next(new AppError('Notification cannot be retried', 400));
  }

  await notification.retry();

  res.status(200).json({
    success: true,
    message: 'Notification queued for retry'
  });
});

// Routes
router.get('/', protect, validatePagination, getNotifications);
router.get('/stats', protect, authorize('enduser'), getNotificationStats);
router.get('/:id', protect, validateObjectId('id'), getNotification);

router.post('/', protect, authorize('admin', 'staff'), validateNotification, createNotification);

router.put('/read-all', protect, markAllAsRead);
router.put('/:id/read', protect, validateObjectId('id'), markAsRead);

router.post('/:id/resend', protect, authorize('enduser'), validateObjectId('id'), resendNotification);

router.delete('/:id', protect, validateObjectId('id'), deleteNotification);

module.exports = router;