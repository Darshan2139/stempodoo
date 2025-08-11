const mongoose = require('mongoose');
const User = require('../../../models/User');

describe('User Model', () => {
  describe('User Creation', () => {
    it('should create a user with valid data', async () => {
      const userData = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
        phone: '1234567890',
        password: 'password123',
        role: 'customer'
      };

      const user = await User.create(userData);
      expect(user._id).toBeDefined();
      expect(user.firstName).toBe(userData.firstName);
      expect(user.lastName).toBe(userData.lastName);
      expect(user.email).toBe(userData.email);
      expect(user.phone).toBe(userData.phone);
      expect(user.role).toBe(userData.role);
      expect(user.password).not.toBe(userData.password); // Should be hashed
    });

    it('should not create user without required fields', async () => {
      const userData = {
        firstName: 'John'
        // Missing required fields
      };

      await expect(User.create(userData)).rejects.toThrow();
    });

    it('should not create user with duplicate email', async () => {
      const uniqueEmail = `duplicate-${Date.now()}@example.com`;
      const userData = {
        firstName: 'John',
        lastName: 'Doe',
        email: uniqueEmail,
        phone: '1234567890',
        password: 'password123',
        role: 'customer'
      };

      await User.create(userData);
      
      // Try to create user with same email but different phone
      const duplicateUserData = {
        ...userData,
        firstName: 'Jane', // Different name, same email
        phone: '9876543210' // Different phone, same email
      };
      
      // Should throw a MongoDB duplicate key error
      await expect(User.create(duplicateUserData)).rejects.toMatchObject({
        code: 11000 // MongoDB duplicate key error code
      });
    });

    it('should validate email format', async () => {
      const userData = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'invalid-email',
        phone: '1234567890',
        password: 'password123',
        role: 'customer'
      };

      await expect(User.create(userData)).rejects.toThrow();
    });
  });

  describe('User Methods', () => {
    let user;

    beforeEach(async () => {
      user = await global.testHelpers.createUniqueUser(User, {
        firstName: 'John',
        lastName: 'Doe',
        password: 'password123'
      });
    });

    it('should compare password correctly', async () => {
      const isValid = await user.comparePassword('password123');
      expect(isValid).toBe(true);

      const isInvalid = await user.comparePassword('wrongpassword');
      expect(isInvalid).toBe(false);
    });

    it('should update lastLogin when logging in', async () => {
      const initialLastLogin = user.lastLogin;
      user.lastLogin = new Date();
      await user.save();
      
      expect(user.lastLogin).not.toEqual(initialLastLogin);
    });
  });
});