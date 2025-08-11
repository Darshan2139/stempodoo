const mongoose = require('mongoose');
const User = require('../../../models/User');
const Product = require('../../../models/Product');

describe('Product Model', () => {
  let user;

  beforeEach(async () => {
    user = await global.testHelpers.createUniqueUser(User);
  });

  describe('Product Creation', () => {
    it('should create a product with valid data', async () => {
      const productData = {
        name: 'Test Laptop',
        description: 'A high-performance laptop for rental',
        sku: 'LAPTOP-001',
        category: 'electronics',
        brand: 'Apple',
        model: 'MacBook Pro',
        rentalRates: {
          daily: { price: 150, minimumDays: 1 }
        },
        inventory: {
          totalUnits: 5,
          availableUnits: 5
        },
        securityDeposit: 500,
        condition: 'excellent',
        specifications: [
          { name: 'Brand', value: 'Apple' },
          { name: 'Model', value: 'MacBook Pro' }
        ],
        createdBy: user._id
      };

      const product = await Product.create(productData);
      expect(product._id).toBeDefined();
      expect(product.name).toBe(productData.name);
      expect(product.category).toBe(productData.category);
      expect(product.rentalRates.daily.price).toBe(productData.rentalRates.daily.price);
      expect(product.inventory.totalUnits).toBe(5);
    });

    it('should not create product without required fields', async () => {
      const productData = {
        name: 'Test Product'
        // Missing required fields: description, sku, category, inventory, createdBy
      };

      await expect(Product.create(productData)).rejects.toThrow();
    });

    it('should validate inventory totals', async () => {
      const productData = {
        name: 'Test Product',
        description: 'Test description',
        sku: 'TEST-001',
        category: 'electronics',
        inventory: {
          totalUnits: 5,
          availableUnits: 10 // More available than total - should fail
        },
        createdBy: user._id
      };

      await expect(Product.create(productData)).rejects.toThrow();
    });

    it('should set default values correctly', async () => {
      const productData = {
        name: 'Test Product',
        description: 'Test description',
        sku: 'TEST-002',
        category: 'electronics',
        inventory: {
          totalUnits: 3,
          availableUnits: 3
        },
        createdBy: user._id
        // Not setting condition, isRentable, isActive
      };

      const product = await Product.create(productData);
      expect(product.condition).toBe('good'); // Default
      expect(product.isRentable).toBe(true); // Default
      expect(product.isActive).toBe(true); // Default
    });
  });

  describe('Product Search and Filtering', () => {
    beforeEach(async () => {
      // Create test products with unique SKUs
      await Product.create({
        name: 'Laptop Pro',
        description: 'Professional laptop',
        sku: 'LAPTOP-PRO-' + Date.now(),
        category: 'electronics',
        rentalRates: { daily: { price: 200 } },
        inventory: { totalUnits: 2, availableUnits: 2 },
        securityDeposit: 600,
        createdBy: user._id
      });

      await Product.create({
        name: 'Camera DSLR',
        description: 'Professional camera',
        sku: 'CAMERA-' + Date.now(),
        category: 'equipment',
        rentalRates: { daily: { price: 150 } },
        inventory: { totalUnits: 1, availableUnits: 0 },
        securityDeposit: 400,
        isRentable: false,
        createdBy: user._id
      });
    });

    it('should find products by category', async () => {
      const electronics = await Product.find({ category: 'electronics' });
      expect(electronics).toHaveLength(1);
      expect(electronics[0].name).toBe('Laptop Pro');
    });

    it('should find rentable products only', async () => {
      const rentable = await Product.find({ isRentable: true });
      expect(rentable).toHaveLength(1);
      expect(rentable[0].name).toBe('Laptop Pro');
    });

    it('should find products with available inventory', async () => {
      const available = await Product.find({ 'inventory.availableUnits': { $gt: 0 } });
      expect(available).toHaveLength(1);
      expect(available[0].name).toBe('Laptop Pro');
    });
  });
});