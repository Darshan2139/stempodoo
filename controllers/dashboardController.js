const Rental = require('../models/Rental');
const Product = require('../models/Product');
const Payment = require('../models/Payment');
const Invoice = require('../models/Invoice');
const User = require('../models/User');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { getDateRanges } = require('../utils/helpers');

// @desc    Get dashboard overview
// @route   GET /api/dashboard/overview
// @access  Private (Staff only)
const getDashboardOverview = asyncHandler(async (req, res) => {
  const dateRanges = getDateRanges();
  const today = dateRanges.today;
  const thisMonth = dateRanges.thisMonth;
  const lastMonth = dateRanges.lastMonth;

  // Get basic counts
  const [
    totalRentals,
    activeRentals,
    totalCustomers,
    totalProducts,
    todayPickups,
    todayReturns,
    overdueRentals,
    pendingPayments
  ] = await Promise.all([
    Rental.countDocuments(),
    Rental.countDocuments({ status: { $in: ['confirmed', 'picked_up'] } }),
    User.countDocuments({ role: 'customer' }),
    Product.countDocuments({ isRentable: true }),
    Rental.countDocuments({
      status: 'confirmed',
      'rentalPeriod.startDate': {
        $gte: today.start,
        $lte: today.end
      }
    }),
    Rental.countDocuments({
      status: 'picked_up',
      'rentalPeriod.endDate': {
        $gte: today.start,
        $lte: today.end
      }
    }),
    Rental.countDocuments({ status: 'overdue' }),
    Invoice.countDocuments({ 
      status: { $in: ['pending', 'partially_paid'] },
      dueDate: { $lte: new Date() }
    })
  ]);

  // Get revenue data
  const [thisMonthRevenue, lastMonthRevenue] = await Promise.all([
    Payment.aggregate([
      {
        $match: {
          status: 'completed',
          createdAt: { $gte: thisMonth.start, $lte: thisMonth.end }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$amount' }
        }
      }
    ]),
    Payment.aggregate([
      {
        $match: {
          status: 'completed',
          createdAt: { $gte: lastMonth.start, $lte: lastMonth.end }
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$amount' }
        }
      }
    ])
  ]);

  const currentRevenue = thisMonthRevenue[0]?.total || 0;
  const previousRevenue = lastMonthRevenue[0]?.total || 0;
  const revenueGrowth = previousRevenue > 0 
    ? ((currentRevenue - previousRevenue) / previousRevenue * 100).toFixed(2)
    : 0;

  // Get rental status breakdown
  const rentalStatusBreakdown = await Rental.aggregate([
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ]);

  const overview = {
    totalRentals,
    activeRentals,
    totalCustomers,
    totalProducts,
    todayPickups,
    todayReturns,
    overdueRentals,
    pendingPayments,
    revenue: {
      current: currentRevenue,
      previous: previousRevenue,
      growth: revenueGrowth
    },
    rentalStatusBreakdown
  };

  res.status(200).json({
    success: true,
    data: overview
  });
});

// @desc    Get revenue analytics
// @route   GET /api/dashboard/revenue
// @access  Private (Staff only)
const getRevenueAnalytics = asyncHandler(async (req, res) => {
  const { period = 'monthly', startDate, endDate } = req.query;
  
  let start, end, groupBy;
  
  if (startDate && endDate) {
    start = new Date(startDate);
    end = new Date(endDate);
  } else {
    const dateRanges = getDateRanges();
    if (period === 'daily') {
      start = dateRanges.last30Days.start;
      end = dateRanges.last30Days.end;
    } else {
      start = dateRanges.lastYear.start;
      end = dateRanges.thisYear.end;
    }
  }

  // Set groupBy based on period
  switch (period) {
    case 'daily':
      groupBy = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' },
        day: { $dayOfMonth: '$createdAt' }
      };
      break;
    case 'weekly':
      groupBy = {
        year: { $year: '$createdAt' },
        week: { $week: '$createdAt' }
      };
      break;
    case 'yearly':
      groupBy = {
        year: { $year: '$createdAt' }
      };
      break;
    default: // monthly
      groupBy = {
        year: { $year: '$createdAt' },
        month: { $month: '$createdAt' }
      };
  }

  const revenueData = await Payment.aggregate([
    {
      $match: {
        status: 'completed',
        type: { $ne: 'refund' },
        createdAt: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: groupBy,
        totalRevenue: { $sum: '$amount' },
        totalTransactions: { $sum: 1 },
        averageTransaction: { $avg: '$amount' }
      }
    },
    {
      $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 }
    }
  ]);

  // Get payment method breakdown
  const paymentMethodBreakdown = await Payment.aggregate([
    {
      $match: {
        status: 'completed',
        type: { $ne: 'refund' },
        createdAt: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: '$method',
        totalAmount: { $sum: '$amount' },
        count: { $sum: 1 }
      }
    },
    {
      $sort: { totalAmount: -1 }
    }
  ]);

  // Get refund data
  const refundData = await Payment.aggregate([
    {
      $match: {
        type: 'refund',
        createdAt: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: null,
        totalRefunds: { $sum: '$amount' },
        refundCount: { $sum: 1 }
      }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      revenueData,
      paymentMethodBreakdown,
      refundData: refundData[0] || { totalRefunds: 0, refundCount: 0 },
      period,
      dateRange: { start, end }
    }
  });
});

// @desc    Get product analytics
// @route   GET /api/dashboard/products
// @access  Private (Staff only)
const getProductAnalytics = asyncHandler(async (req, res) => {
  const dateRanges = getDateRanges();
  const { startDate, endDate } = req.query;
  
  const start = startDate ? new Date(startDate) : dateRanges.last30Days.start;
  const end = endDate ? new Date(endDate) : dateRanges.last30Days.end;

  // Most rented products
  const mostRentedProducts = await Rental.aggregate([
    {
      $match: {
        createdAt: { $gte: start, $lte: end },
        status: { $ne: 'cancelled' }
      }
    },
    {
      $unwind: '$items'
    },
    {
      $group: {
        _id: '$items.product',
        totalQuantity: { $sum: '$items.quantity' },
        totalRevenue: { $sum: '$items.totalPrice' },
        rentalCount: { $sum: 1 }
      }
    },
    {
      $lookup: {
        from: 'products',
        localField: '_id',
        foreignField: '_id',
        as: 'product'
      }
    },
    {
      $unwind: '$product'
    },
    {
      $sort: { totalQuantity: -1 }
    },
    {
      $limit: 10
    },
    {
      $project: {
        productName: '$product.name',
        sku: '$product.sku',
        category: '$product.category',
        totalQuantity: 1,
        totalRevenue: 1,
        rentalCount: 1
      }
    }
  ]);

  // Category performance
  const categoryPerformance = await Rental.aggregate([
    {
      $match: {
        createdAt: { $gte: start, $lte: end },
        status: { $ne: 'cancelled' }
      }
    },
    {
      $unwind: '$items'
    },
    {
      $lookup: {
        from: 'products',
        localField: 'items.product',
        foreignField: '_id',
        as: 'product'
      }
    },
    {
      $unwind: '$product'
    },
    {
      $group: {
        _id: '$product.category',
        totalRevenue: { $sum: '$items.totalPrice' },
        totalQuantity: { $sum: '$items.quantity' },
        rentalCount: { $sum: 1 }
      }
    },
    {
      $sort: { totalRevenue: -1 }
    }
  ]);

  // Inventory status
  const inventoryStatus = await Product.aggregate([
    {
      $match: { isRentable: true }
    },
    {
      $group: {
        _id: null,
        totalProducts: { $sum: 1 },
        totalUnits: { $sum: '$inventory.totalUnits' },
        availableUnits: { $sum: '$inventory.availableUnits' },
        reservedUnits: { $sum: '$inventory.reservedUnits' },
        outOfStock: {
          $sum: {
            $cond: [{ $eq: ['$inventory.availableUnits', 0] }, 1, 0]
          }
        },
        lowStock: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $gt: ['$inventory.availableUnits', 0] },
                  { $lte: ['$inventory.availableUnits', '$inventory.minimumStock'] }
                ]
              },
              1,
              0
            ]
          }
        }
      }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      mostRentedProducts,
      categoryPerformance,
      inventoryStatus: inventoryStatus[0] || {},
      dateRange: { start, end }
    }
  });
});

// @desc    Get customer analytics
// @route   GET /api/dashboard/customers
// @access  Private (Staff only)
const getCustomerAnalytics = asyncHandler(async (req, res) => {
  const dateRanges = getDateRanges();
  const { startDate, endDate } = req.query;
  
  const start = startDate ? new Date(startDate) : dateRanges.last30Days.start;
  const end = endDate ? new Date(endDate) : dateRanges.last30Days.end;

  // Top customers by revenue
  const topCustomers = await Rental.aggregate([
    {
      $match: {
        createdAt: { $gte: start, $lte: end },
        status: { $ne: 'cancelled' }
      }
    },
    {
      $group: {
        _id: '$customer',
        totalRevenue: { $sum: '$pricing.totalAmount' },
        totalRentals: { $sum: 1 },
        averageOrderValue: { $avg: '$pricing.totalAmount' }
      }
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'customer'
      }
    },
    {
      $unwind: '$customer'
    },
    {
      $sort: { totalRevenue: -1 }
    },
    {
      $limit: 10
    },
    {
      $project: {
        customerName: {
          $concat: ['$customer.firstName', ' ', '$customer.lastName']
        },
        customerType: '$customer.customerType',
        email: '$customer.email',
        totalRevenue: 1,
        totalRentals: 1,
        averageOrderValue: 1
      }
    }
  ]);

  // Customer growth
  const customerGrowth = await User.aggregate([
    {
      $match: {
        role: 'customer',
        createdAt: { $gte: start, $lte: end }
      }
    },
    {
      $group: {
        _id: {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' },
          day: { $dayOfMonth: '$createdAt' }
        },
        newCustomers: { $sum: 1 }
      }
    },
    {
      $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 }
    }
  ]);

  // Customer type breakdown
  const customerTypeBreakdown = await User.aggregate([
    {
      $match: { role: 'customer' }
    },
    {
      $group: {
        _id: '$customerType',
        count: { $sum: 1 }
      }
    }
  ]);

  // Customer rental frequency
  const rentalFrequency = await Rental.aggregate([
    {
      $match: {
        status: { $ne: 'cancelled' }
      }
    },
    {
      $group: {
        _id: '$customer',
        rentalCount: { $sum: 1 }
      }
    },
    {
      $group: {
        _id: '$rentalCount',
        customerCount: { $sum: 1 }
      }
    },
    {
      $sort: { _id: 1 }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      topCustomers,
      customerGrowth,
      customerTypeBreakdown,
      rentalFrequency,
      dateRange: { start, end }
    }
  });
});

// @desc    Get operational metrics
// @route   GET /api/dashboard/operations
// @access  Private (Staff only)
const getOperationalMetrics = asyncHandler(async (req, res) => {
  const dateRanges = getDateRanges();
  const today = dateRanges.today;
  const thisWeek = dateRanges.thisWeek;
  const thisMonth = dateRanges.thisMonth;

  // Today's schedule
  const todaySchedule = {
    pickups: await Rental.find({
      status: 'confirmed',
      'rentalPeriod.startDate': {
        $gte: today.start,
        $lte: today.end
      }
    })
    .populate('customer', 'firstName lastName phone')
    .populate('items.product', 'name')
    .limit(10),

    returns: await Rental.find({
      status: 'picked_up',
      'rentalPeriod.endDate': {
        $gte: today.start,
        $lte: today.end
      }
    })
    .populate('customer', 'firstName lastName phone')
    .populate('items.product', 'name')
    .limit(10)
  };

  // Overdue rentals
  const overdueRentals = await Rental.find({
    status: 'overdue'
  })
  .populate('customer', 'firstName lastName phone email')
  .populate('items.product', 'name')
  .sort({ 'rentalPeriod.endDate': 1 })
  .limit(10);

  // Recent activity
  const recentRentals = await Rental.find({})
    .populate('customer', 'firstName lastName')
    .populate('items.product', 'name')
    .sort({ createdAt: -1 })
    .limit(5);

  // Average rental duration
  const averageRentalDuration = await Rental.aggregate([
    {
      $match: {
        status: 'returned',
        createdAt: { $gte: thisMonth.start }
      }
    },
    {
      $project: {
        duration: {
          $divide: [
            { $subtract: ['$rentalPeriod.endDate', '$rentalPeriod.startDate'] },
            1000 * 60 * 60 * 24 // Convert to days
          ]
        }
      }
    },
    {
      $group: {
        _id: null,
        averageDuration: { $avg: '$duration' }
      }
    }
  ]);

  // Performance metrics
  const performanceMetrics = {
    onTimePickupRate: await calculateOnTimeRate('pickup', thisMonth),
    onTimeReturnRate: await calculateOnTimeRate('return', thisMonth),
    cancellationRate: await calculateCancellationRate(thisMonth),
    averageRentalDuration: averageRentalDuration[0]?.averageDuration || 0
  };

  res.status(200).json({
    success: true,
    data: {
      todaySchedule,
      overdueRentals,
      recentRentals,
      performanceMetrics
    }
  });
});

// Helper function to calculate on-time rates
async function calculateOnTimeRate(type, dateRange) {
  const field = type === 'pickup' ? 'actualPickupDate' : 'actualReturnDate';
  const scheduledField = type === 'pickup' ? 'rentalPeriod.startDate' : 'rentalPeriod.endDate';
  
  const totalRentals = await Rental.countDocuments({
    [field]: { $exists: true },
    createdAt: { $gte: dateRange.start, $lte: dateRange.end }
  });

  if (totalRentals === 0) return 0;

  const onTimeRentals = await Rental.countDocuments({
    [field]: { $exists: true },
    createdAt: { $gte: dateRange.start, $lte: dateRange.end },
    $expr: { $lte: [`$${field}`, `$${scheduledField}`] }
  });

  return ((onTimeRentals / totalRentals) * 100).toFixed(2);
}

// Helper function to calculate cancellation rate
async function calculateCancellationRate(dateRange) {
  const totalRentals = await Rental.countDocuments({
    createdAt: { $gte: dateRange.start, $lte: dateRange.end }
  });

  if (totalRentals === 0) return 0;

  const cancelledRentals = await Rental.countDocuments({
    status: 'cancelled',
    createdAt: { $gte: dateRange.start, $lte: dateRange.end }
  });

  return ((cancelledRentals / totalRentals) * 100).toFixed(2);
}

module.exports = {
  getDashboardOverview,
  getRevenueAnalytics,
  getProductAnalytics,
  getCustomerAnalytics,
  getOperationalMetrics
};