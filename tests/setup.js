const mongoose = require('mongoose');
require('dotenv').config();

// Test database configuration
const MONGODB_TEST_URI = process.env.MONGODB_TEST_URI || 
  process.env.MONGODB_URI?.replace(/\/[^/]+(\?|$)/, '/test-rental-management$1') ||
  'mongodb://localhost:27017/test-rental-management';

// Global test setup
beforeAll(async () => {
  // Connect to test database
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(MONGODB_TEST_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
  }
  
  console.log('🧪 Connected to test database');
});

// Clean up after each test
afterEach(async () => {
  // Clear all collections after each test
  const collections = Object.keys(mongoose.connection.collections);
  for (const collectionName of collections) {
    const collection = mongoose.connection.collections[collectionName];
    await collection.deleteMany({});
  }
});

// Global test teardown
afterAll(async () => {
  // Close database connection
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
  console.log('🧪 Disconnected from test database');
});

// Global test helpers
global.testHelpers = {
  createTestUser: async (User) => {
    const userData = {
      firstName: 'Test',
      lastName: 'User',
      email: 'test@example.com',
      phone: '1234567890',
      password: 'password123',
      role: 'customer'
    };
    return await User.create(userData);
  },
  
  createTestProduct: async (Product, userId) => {
    const productData = {
      name: 'Test Product',
      description: 'A test product for rental',
      sku: 'TEST-' + Date.now(),
      category: 'electronics',
      rentalRates: {
        daily: { price: 100, minimumDays: 1 }
      },
      inventory: {
        totalUnits: 3,
        availableUnits: 3
      },
      securityDeposit: 200,
      condition: 'good',
      specifications: [
        { name: 'Brand', value: 'TestBrand' },
        { name: 'Model', value: 'TestModel' }
      ],
      createdBy: userId
    };
    return await Product.create(productData);
  },
  
  createAuthToken: (jwt, userId, role = 'customer') => {
    return jwt.sign(
      { 
        id: userId, 
        role: role,
        email: 'test@example.com'
      },
      process.env.JWT_SECRET || 'test-secret',
      { 
        expiresIn: '1h',
        issuer: process.env.APP_NAME || 'Rental Management System',
        audience: 'rental-app-users'
      }
    );
  },

  createUniqueUser: async (User, overrides = {}) => {
    const userData = {
      firstName: 'Test',
      lastName: 'User',
      email: `test-${Date.now()}@example.com`, // Unique email
      phone: `12345${Date.now().toString().slice(-5)}`, // Unique phone
      password: 'password123',
      role: 'customer',
      ...overrides
    };
    return await User.create(userData);
  }
};