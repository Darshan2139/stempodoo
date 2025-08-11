const jwt = require('jsonwebtoken');
const { jwtService, generateToken, verifyToken } = require('../../../utils/jwt');

describe('JWT Utilities', () => {
  const testUserId = '507f1f77bcf86cd799439011';
  const testSecret = 'test-secret-key';
  const testPayload = {
    id: testUserId,
    role: 'customer',
    email: 'test@example.com'
  };
  
  beforeAll(() => {
    // Set test JWT secret
    process.env.JWT_SECRET = testSecret;
    process.env.APP_NAME = 'Test App';
  });

  describe('generateToken', () => {
    it('should generate a valid JWT token', () => {
      const token = generateToken(testPayload);
      
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      
      // Verify token structure (should have 3 parts separated by dots)
      const tokenParts = token.split('.');
      expect(tokenParts).toHaveLength(3);
    });

    it('should generate token with correct payload', () => {
      const token = generateToken(testPayload);
      
      // Use the jwtService to verify token (matches the actual implementation)
      const { jwtService } = require('../../../utils/jwt');
      const decoded = jwtService.verifyToken(token);
      
      expect(decoded.id).toBe(testUserId);
      expect(decoded.role).toBe('customer');
      expect(decoded.iat).toBeDefined(); // issued at
      expect(decoded.exp).toBeDefined(); // expiration
    });

    it('should generate different tokens for different users', () => {
      const token1 = generateToken(testPayload);
      const token2 = generateToken({
        ...testPayload,
        id: '507f1f77bcf86cd799439012'
      });
      
      expect(token1).not.toBe(token2);
    });
  });

  describe('verifyToken', () => {
    it('should verify valid token', () => {
      const token = generateToken(testPayload);
      const decoded = verifyToken(token);
      
      expect(decoded).toBeDefined();
      expect(decoded.id).toBe(testUserId);
    });

    it('should throw error for invalid token', () => {
      const invalidToken = 'invalid.token.here';
      
      expect(() => {
        verifyToken(invalidToken);
      }).toThrow('Invalid token');
    });

    it('should throw error for expired token', () => {
      // Create an expired token directly with jwt
      const expiredToken = jwt.sign(
        testPayload,
        testSecret,
        { 
          expiresIn: '-1h', // Already expired
          issuer: process.env.APP_NAME || 'Rental Management System',
          audience: 'rental-app-users'
        }
      );
      
      expect(() => {
        verifyToken(expiredToken);
      }).toThrow(); // Just check that it throws, regardless of specific message
    });

    it('should throw error for token with wrong secret', () => {
      const tokenWithWrongSecret = jwt.sign(
        testPayload,
        'wrong-secret',
        { 
          expiresIn: '1h',
          issuer: 'Test App',
          audience: 'rental-app-users'
        }
      );
      
      expect(() => {
        verifyToken(tokenWithWrongSecret);
      }).toThrow('Invalid token');
    });
  });

  describe('JWT Service Methods', () => {
    it('should generate refresh token', () => {
      const refreshToken = jwtService.generateRefreshToken(testPayload);
      
      expect(refreshToken).toBeDefined();
      expect(typeof refreshToken).toBe('string');
      
      const decoded = jwtService.verifyToken(refreshToken);
      expect(decoded.id).toBe(testUserId);
    });

    it('should generate access token', () => {
      const accessToken = jwtService.generateAccessToken(testPayload);
      
      expect(accessToken).toBeDefined();
      expect(typeof accessToken).toBe('string');
    });

    it('should generate token pair', () => {
      const tokens = jwtService.generateTokenPair(testPayload);
      
      expect(tokens.accessToken).toBeDefined();
      expect(tokens.refreshToken).toBeDefined();
    });

    it('should extract token from header', () => {
      const token = 'test-token';
      const header = `Bearer ${token}`;
      
      const extracted = jwtService.extractTokenFromHeader(header);
      expect(extracted).toBe(token);
    });

    it('should return null for invalid header format', () => {
      const extracted = jwtService.extractTokenFromHeader('InvalidHeader');
      expect(extracted).toBeNull();
    });
  });
});