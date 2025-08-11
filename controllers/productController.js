const Product = require('../models/Product');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const cloudinary = require('../config/cloudinary');
const { buildQuery, buildSort, getPaginationData } = require('../utils/helpers');

// @desc    Get all products
// @route   GET /api/products
// @access  Public
const getProducts = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  // Build query from filters
  const query = buildQuery(req.query);
  
  // Build sort options
  const sort = buildSort(req.query.sortBy, req.query.sortOrder);

  // Execute query with pagination
  const products = await Product.find(query)
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .populate('createdBy', 'firstName lastName');

  const total = await Product.countDocuments(query);
  const pagination = getPaginationData(page, limit, total);

  res.status(200).json({
    success: true,
    data: products,
    pagination
  });
});

// @desc    Get single product
// @route   GET /api/products/:id
// @access  Public
const getProduct = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id)
    .populate('createdBy', 'firstName lastName')
    .populate('reviews.user', 'firstName lastName');

  if (!product) {
    return next(new AppError('Product not found', 404));
  }

  res.status(200).json({
    success: true,
    data: product
  });
});

// @desc    Create new product
// @route   POST /api/products
// @access  Private (Admin/Staff)
const createProduct = asyncHandler(async (req, res) => {
  req.body.createdBy = req.user._id;

  const product = await Product.create(req.body);

  res.status(201).json({
    success: true,
    message: 'Product created successfully',
    data: product
  });
});

// @desc    Update product
// @route   PUT /api/products/:id
// @access  Private (Admin/Staff)
const updateProduct = asyncHandler(async (req, res, next) => {
  let product = await Product.findById(req.params.id);

  if (!product) {
    return next(new AppError('Product not found', 404));
  }

  product = await Product.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });

  res.status(200).json({
    success: true,
    message: 'Product updated successfully',
    data: product
  });
});

// @desc    Delete product
// @route   DELETE /api/products/:id
// @access  Private (Admin)
const deleteProduct = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id);

  if (!product) {
    return next(new AppError('Product not found', 404));
  }

  // Check if product has active rentals
  const Rental = require('../models/Rental');
  const activeRentals = await Rental.find({
    'items.product': product._id,
    status: { $in: ['confirmed', 'picked_up'] }
  });

  if (activeRentals.length > 0) {
    return next(new AppError('Cannot delete product with active rentals', 400));
  }

  // Delete images from Cloudinary
  if (product.images && product.images.length > 0) {
    for (const image of product.images) {
      if (image.publicId) {
        await cloudinary.uploader.destroy(image.publicId);
      }
    }
  }

  await product.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Product deleted successfully'
  });
});

// @desc    Upload product images
// @route   POST /api/products/:id/images
// @access  Private (Admin/Staff)
const uploadProductImages = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id);

  if (!product) {
    return next(new AppError('Product not found', 404));
  }

  if (!req.files || req.files.length === 0) {
    return next(new AppError('Please upload at least one image', 400));
  }

  const uploadedImages = [];

  for (const file of req.files) {
    try {
      const result = await cloudinary.uploader.upload(file.dataUrl, {
        folder: 'rental-products',
        transformation: [
          { width: 1200, height: 1200, crop: 'limit' },
          { quality: 'auto' }
        ]
      });

      uploadedImages.push({
        url: result.secure_url,
        publicId: result.public_id,
        altText: `${product.name} image`
      });
    } catch (error) {
      console.error('Cloudinary upload error:', error);
      return next(new AppError('Error uploading image to cloud storage', 500));
    }
  }

  // Add new images to product
  product.images = product.images.concat(uploadedImages);
  await product.save();

  res.status(200).json({
    success: true,
    message: 'Images uploaded successfully',
    data: {
      images: uploadedImages,
      product
    }
  });
});

// @desc    Delete product image
// @route   DELETE /api/products/:id/images/:imageId
// @access  Private (Admin/Staff)
const deleteProductImage = asyncHandler(async (req, res, next) => {
  const product = await Product.findById(req.params.id);

  if (!product) {
    return next(new AppError('Product not found', 404));
  }

  const imageIndex = product.images.findIndex(
    img => img._id.toString() === req.params.imageId
  );

  if (imageIndex === -1) {
    return next(new AppError('Image not found', 404));
  }

  const image = product.images[imageIndex];

  // Delete from Cloudinary
  if (image.publicId) {
    await cloudinary.uploader.destroy(image.publicId);
  }

  // Remove from product
  product.images.splice(imageIndex, 1);
  await product.save();

  res.status(200).json({
    success: true,
    message: 'Image deleted successfully'
  });
});

// @desc    Check product availability
// @route   POST /api/products/:id/check-availability
// @access  Public
const checkAvailability = asyncHandler(async (req, res, next) => {
  const { startDate, endDate, quantity = 1 } = req.body;
  const product = await Product.findById(req.params.id);

  if (!product) {
    return next(new AppError('Product not found', 404));
  }

  const isAvailable = await product.checkAvailability(new Date(startDate), new Date(endDate), quantity);

  res.status(200).json({
    success: true,
    data: {
      available: isAvailable,
      requestedQuantity: quantity,
      totalUnits: product.inventory.totalUnits,
      availableUnits: product.inventory.availableUnits
    }
  });
});

// @desc    Add product review
// @route   POST /api/products/:id/reviews
// @access  Private
const addProductReview = asyncHandler(async (req, res, next) => {
  const { rating, comment } = req.body;
  const product = await Product.findById(req.params.id);

  if (!product) {
    return next(new AppError('Product not found', 404));
  }

  // Check if user has rented this product
  const Rental = require('../models/Rental');
  const userRental = await Rental.findOne({
    customer: req.user._id,
    'items.product': product._id,
    status: 'returned'
  });

  if (!userRental) {
    return next(new AppError('You can only review products you have rented', 400));
  }

  // Check if user already reviewed this product
  const existingReview = product.reviews.find(
    review => review.user.toString() === req.user._id.toString()
  );

  if (existingReview) {
    return next(new AppError('You have already reviewed this product', 400));
  }

  const review = {
    user: req.user._id,
    rating: parseInt(rating),
    comment,
    date: new Date()
  };

  product.reviews.push(review);
  await product.save();

  await product.populate('reviews.user', 'firstName lastName');

  res.status(201).json({
    success: true,
    message: 'Review added successfully',
    data: product.reviews[product.reviews.length - 1]
  });
});

// @desc    Get product categories
// @route   GET /api/products/categories
// @access  Public
const getProductCategories = asyncHandler(async (req, res) => {
  const categories = await Product.distinct('category');
  const categoriesWithCounts = await Product.aggregate([
    { $group: { _id: '$category', count: { $sum: 1 } } },
    { $sort: { count: -1 } }
  ]);

  res.status(200).json({
    success: true,
    data: {
      categories,
      categoriesWithCounts
    }
  });
});

// @desc    Get featured products
// @route   GET /api/products/featured
// @access  Public
const getFeaturedProducts = asyncHandler(async (req, res) => {
  const featuredProducts = await Product.find({ featured: true })
    .limit(8)
    .sort('-createdAt')
    .populate('createdBy', 'firstName lastName');

  res.status(200).json({
    success: true,
    data: featuredProducts
  });
});

module.exports = {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  uploadProductImages,
  deleteProductImage,
  checkAvailability,
  addProductReview,
  getProductCategories,
  getFeaturedProducts
};