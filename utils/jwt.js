const jwt = require('jsonwebtoken');
const crypto = require('crypto');

/**
 * JWT Utility Functions for Rental Management System
 */
class JWTService {
  constructor() {
    this.secret = process.env.JWT_SECRET;
    this.expire = process.env.JWT_EXPIRE || '7d';
  }

  /**
   * Generate JWT token for user authentication
   * @param {Object} payload - User data to include in token
   * @param {string} payload.id - User ID
   * @param {string} payload.role - User role
   * @param {string} payload.email - User email (optional)
   * @param {string} expiresIn - Token expiration time (optional)
   * @returns {string} JWT token
   */
  generateToken(payload, expiresIn = this.expire) {
    try {
      return jwt.sign(payload, this.secret, {
        expiresIn,
        issuer: process.env.APP_NAME || 'Rental Management System',
        audience: 'rental-app-users'
      });
    } catch (error) {
      throw new Error(`Error generating JWT token: ${error.message}`);
    }
  }

  /**
   * Verify and decode JWT token
   * @param {string} token - JWT token to verify
   * @returns {Object} Decoded token payload
   */
  verifyToken(token) {
    try {
      return jwt.verify(token, this.secret, {
        issuer: process.env.APP_NAME || 'Rental Management System',
        audience: 'rental-app-users'
      });
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        throw new Error('Token has expired');
      } else if (error.name === 'JsonWebTokenError') {
        throw new Error('Invalid token');
      } else {
        throw new Error(`Token verification failed: ${error.message}`);
      }
    }
  }

  /**
   * Decode JWT token without verification (for debugging)
   * @param {string} token - JWT token to decode
   * @returns {Object} Decoded token data
   */
  decodeToken(token) {
    try {
      return jwt.decode(token, { complete: true });
    } catch (error) {
      throw new Error(`Error decoding token: ${error.message}`);
    }
  }

  /**
   * Generate refresh token
   * @param {Object} payload - User data
   * @returns {string} Refresh token
   */
  generateRefreshToken(payload) {
    return this.generateToken(payload, '30d');
  }

  /**
   * Generate short-lived access token
   * @param {Object} payload - User data
   * @returns {string} Access token
   */
  generateAccessToken(payload) {
    return this.generateToken(payload, '15m');
  }

  /**
   * Generate password reset token
   * @param {string} userId - User ID
   * @returns {string} Reset token
   */
  generateResetToken(userId) {
    return this.generateToken(
      { id: userId, type: 'password_reset' },
      '1h'
    );
  }

  /**
   * Generate email verification token
   * @param {string} userId - User ID
   * @param {string} email - User email
   * @returns {string} Verification token
   */
  generateVerificationToken(userId, email) {
    return this.generateToken(
      { id: userId, email, type: 'email_verification' },
      '24h'
    );
  }

  /**
   * Extract token from Authorization header
   * @param {string} authHeader - Authorization header value
   * @returns {string|null} Token or null if not found
   */
  extractTokenFromHeader(authHeader) {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    return authHeader.slice(7); // Remove 'Bearer ' prefix
  }

  /**
   * Check if token is expired
   * @param {string} token - JWT token
   * @returns {boolean} True if expired
   */
  isTokenExpired(token) {
    try {
      const decoded = this.decodeToken(token);
      const currentTime = Math.floor(Date.now() / 1000);
      return decoded.payload.exp < currentTime;
    } catch (error) {
      return true;
    }
  }

  /**
   * Get token expiration date
   * @param {string} token - JWT token
   * @returns {Date|null} Expiration date or null if invalid
   */
  getTokenExpiration(token) {
    try {
      const decoded = this.decodeToken(token);
      return new Date(decoded.payload.exp * 1000);
    } catch (error) {
      return null;
    }
  }

  /**
   * Generate secure API key
   * @param {number} length - Key length in bytes (default: 32)
   * @returns {string} Secure API key
   */
  generateAPIKey(length = 32) {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * Create token pair (access + refresh)
   * @param {Object} payload - User data
   * @returns {Object} Object with accessToken and refreshToken
   */
  generateTokenPair(payload) {
    return {
      accessToken: this.generateAccessToken(payload),
      refreshToken: this.generateRefreshToken(payload)
    };
  }

  /**
   * Validate token payload structure
   * @param {Object} payload - Token payload
   * @returns {boolean} True if valid
   */
  validatePayload(payload) {
    return payload && 
           typeof payload === 'object' && 
           payload.id && 
           typeof payload.id === 'string';
  }

  /**
   * Create admin token for system operations
   * @param {Object} adminData - Admin user data
   * @returns {string} Admin token
   */
  generateAdminToken(adminData) {
    return this.generateToken(
      { 
        ...adminData, 
        role: 'admin', 
        type: 'admin_access',
        permissions: ['all']
      },
      '1d'
    );
  }
}

// Create singleton instance
const jwtService = new JWTService();

// Helper functions for backward compatibility
const generateToken = (payload, expiresIn) => jwtService.generateToken(payload, expiresIn);
const verifyToken = (token) => jwtService.verifyToken(token);
const decodeToken = (token) => jwtService.decodeToken(token);

module.exports = {
  JWTService,
  jwtService,
  generateToken,
  verifyToken,
  decodeToken
};