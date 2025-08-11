const request = require('supertest');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const User = require('../../models/User');
const Product = require('../../models/Product');

// Create test app
const app = express();
app.use(express.json());

// Import middleware and routes
const { protect } = require('../../middleware/auth');
const productRoutes = require('../../routes/productRoutes');
app.use('/api/products', productRoutes);

describe('Products Integration Tests', () => {
  let user, adminUser, userToken, adminToken;

  beforeEach(async () => {
    // Create test users with unique data
    user = await global.testHelpers.createUniqueUser(User, {
      firstName: 'John',
      lastName: 'Customer',
      password: 'password123',
      role: 'customer'
    });

    adminUser = await global.testHelpers.createUniqueUser(User, {
      firstName: 'Admin',
      lastName: 'User',
      password: 'password123',
      role: 'admin'
    });

    userToken = global.testHelpers.createAuthToken(jwt, user._id, 'customer');
    adminToken = global.testHelpers.createAuthToken(jwt, adminUser._id, 'admin');
  });

  describe('GET /api/products', () => {
    beforeEach(async () => {
      // Create test products
      await Product.create({
        name: 'Laptop Pro',
        description: 'High-performance laptop',
        sku: 'LAPTOP-PRO-001',
        category: 'electronics',
        rentalRates: { daily: { price: 200 } },
        inventory: { totalUnits: 3, availableUnits: 3 },
        securityDeposit: 600,
        createdBy: adminUser._id
      });

      await Product.create({
        name: 'DSLR Camera',
        description: 'Professional camera',
        sku: 'CAMERA-DSLR-001',
        category: 'equipment',
        rentalRates: { daily: { price: 150 } },
        inventory: { totalUnits: 2, availableUnits: 0 },
        securityDeposit: 400,
        isRentable: false,
        createdBy: adminUser._id
      });
    });

    it('should get all products', async () => {
      const response = await request(app)
        .get('/api/products')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.products).toHaveLength(2);
      expect(response.body.data.pagination).toBeDefined();
    });

    it('should filter products by rentable status', async () => {
      const response = await request(app)
        .get('/api/products?isRentable=true')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.products).toHaveLength(1);
      expect(response.body.data.products[0].name).toBe('Laptop Pro');
    });

    it('should filter products by category', async () => {
      const response = await request(app)
        .get('/api/products?category=equipment')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.products).toHaveLength(1);
      expect(response.body.data.products[0].name).toBe('DSLR Camera');
    });

    it('should search products by name', async () => {
      const response = await request(app)
        .get('/api/products?search=laptop')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.products).toHaveLength(1);
      expect(response.body.data.products[0].name).toBe('Laptop Pro');
    });
  });

  describe('POST /api/products', () => {
    it('should create product with admin token', async () => {
      const productData = {
        name: 'Test Product',
        description: 'A test product for rental',
        sku: 'TEST-PRODUCT-001',
        category: 'electronics',
        rentalRates: {
          daily: { price: 100, minimumDays: 1 }
        },
        inventory: {
          totalUnits: 5,
          availableUnits: 5
        },
        securityDeposit: 200,
        specifications: [
          { name: 'Brand', value: 'TestBrand' },
          { name: 'Model', value: 'TestModel' }
        ]
      };

      const response = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(productData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.product.name).toBe(productData.name);
      expect(response.body.data.product.createdBy).toBe(adminUser._id.toString());
    });

    it('should not create product without admin token', async () => {
      const productData = {
        name: 'Test Product',
        description: 'A test product for rental',
        category: 'Electronics',
        rentalPrice: 100,
        securityDeposit: 200
      };

      const response = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${userToken}`)
        .send(productData)
        .expect(403);

      expect(response.body.success).toBe(false);
    });

    it('should validate required fields', async () => {
      const productData = {
        name: 'Test Product'
        // Missing required fields
      };

      const response = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(productData)
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/products/:id', () => {
    let product;

    beforeEach(async () => {
      product = await Product.create({
        name: 'Test Product',
        description: 'Test description',
        sku: 'TEST-SINGLE-001',
        category: 'electronics',
        rentalRates: { daily: { price: 100 } },
        inventory: { totalUnits: 2, availableUnits: 2 },
        securityDeposit: 200,
        createdBy: adminUser._id
      });
    });

    it('should get single product by ID', async () => {
      const response = await request(app)
        .get(`/api/products/${product._id}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.product._id).toBe(product._id.toString());
      expect(response.body.data.product.name).toBe('Test Product');
    });

    it('should return 404 for non-existent product', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      
      const response = await request(app)
        .get(`/api/products/${fakeId}`)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Product not found');
    });
  });

  describe('PUT /api/products/:id', () => {
    let product;

    beforeEach(async () => {
      product = await Product.create({
        name: 'Test Product',
        description: 'Test description',
        sku: 'TEST-UPDATE-001',
        category: 'electronics',
        rentalRates: { daily: { price: 100 } },
        inventory: { totalUnits: 2, availableUnits: 2 },
        securityDeposit: 200,
        createdBy: adminUser._id
      });
    });

    it('should update product with admin token', async () => {
      const updateData = {
        name: 'Updated Product',
        'rentalRates.daily.price': 150
      };

      const response = await request(app)
        .put(`/api/products/${product._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.product.name).toBe('Updated Product');
      expect(response.body.data.product.rentalRates.daily.price).toBe(150);
    });

    it('should not update product without admin token', async () => {
      const updateData = {
        name: 'Updated Product'
      };

      const response = await request(app)
        .put(`/api/products/${product._id}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send(updateData)
        .expect(403);

      expect(response.body.success).toBe(false);
    });
  });

  describe('DELETE /api/products/:id', () => {
    let product;

    beforeEach(async () => {
      product = await Product.create({
        name: 'Test Product',
        description: 'Test description',
        sku: 'TEST-DELETE-001',
        category: 'electronics',
        rentalRates: { daily: { price: 100 } },
        inventory: { totalUnits: 2, availableUnits: 2 },
        securityDeposit: 200,
        createdBy: adminUser._id
      });
    });

    it('should delete product with admin token', async () => {
      const response = await request(app)
        .delete(`/api/products/${product._id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('deleted successfully');

      // Verify product is deleted
      const deletedProduct = await Product.findById(product._id);
      expect(deletedProduct).toBeNull();
    });

    it('should not delete product without admin token', async () => {
      const response = await request(app)
        .delete(`/api/products/${product._id}`)
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      expect(response.body.success).toBe(false);
    });
  });
});