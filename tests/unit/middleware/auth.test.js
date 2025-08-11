const jwt = require('jsonwebtoken');
const User = require('../../../models/User');
const { protect, restrictTo } = require('../../../middleware/auth');

// Mock request, response, and next
const createMockReq = (headers = {}) => ({
  headers,
  get: function(header) { return this.headers[header]; }
});

const createMockRes = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn().mockReturnThis()
});

const createMockNext = () => jest.fn();

describe('Auth Middleware', () => {
  let user;
  let validToken;

  beforeEach(async () => {
    user = await global.testHelpers.createTestUser(User);
    validToken = global.testHelpers.createAuthToken(jwt, user._id);
  });

  describe('protect middleware', () => {
    it('should allow access with valid token', async () => {
      const req = createMockReq({
        authorization: `Bearer ${validToken}`
      });
      const res = createMockRes();
      const next = createMockNext();

      await protect(req, res, next);

      expect(next).toHaveBeenCalled();
      expect(req.user).toBeDefined();
      expect(req.user._id.toString()).toBe(user._id.toString());
    });

    it('should deny access without token', async () => {
      const req = createMockReq();
      const res = createMockRes();
      const next = createMockNext();

      await protect(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: 'Not authorized, no token provided'
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should deny access with invalid token', async () => {
      const req = createMockReq({
        authorization: 'Bearer invalid-token'
      });
      const res = createMockRes();
      const next = createMockNext();

      await protect(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    it('should deny access with expired token', async () => {
      const expiredToken = jwt.sign(
        { userId: user._id },
        process.env.JWT_SECRET || 'test-secret',
        { expiresIn: '-1h' } // Expired
      );

      const req = createMockReq({
        authorization: `Bearer ${expiredToken}`
      });
      const res = createMockRes();
      const next = createMockNext();

      await protect(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('restrictTo middleware', () => {
    it('should allow access for correct role', () => {
      const middleware = restrictTo('customer', 'admin');
      const req = { user: { role: 'customer' } };
      const res = createMockRes();
      const next = createMockNext();

      middleware(req, res, next);

      expect(next).toHaveBeenCalled();
    });

    it('should deny access for incorrect role', () => {
      const middleware = restrictTo('admin');
      const req = { user: { role: 'customer' } };
      const res = createMockRes();
      const next = createMockNext();

      middleware(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: 'Access denied. Insufficient permissions.'
      });
      expect(next).not.toHaveBeenCalled();
    });
  });
});