const mongoose = require('mongoose');
require('dotenv').config();

describe('Database Integration Tests', () => {
  describe('MongoDB Connection', () => {
    it('should connect to test database successfully', async () => {
      expect(mongoose.connection.readyState).toBe(1); // Connected
      expect(mongoose.connection.db).toBeDefined();
    });

    it('should have correct database name', async () => {
      const dbName = mongoose.connection.db.databaseName;
      expect(dbName).toContain('test'); // Should be test database
    });

    it('should be able to perform basic operations', async () => {
      const testCollection = mongoose.connection.db.collection('test-collection');
      
      // Insert test document
      const insertResult = await testCollection.insertOne({
        test: 'data',
        timestamp: new Date()
      });
      
      expect(insertResult.insertedId).toBeDefined();
      
      // Find the document
      const findResult = await testCollection.findOne({
        _id: insertResult.insertedId
      });
      
      expect(findResult).toBeDefined();
      expect(findResult.test).toBe('data');
      
      // Clean up
      await testCollection.deleteOne({ _id: insertResult.insertedId });
    });
  });

  describe('Database Collections', () => {
    it('should create and drop collections properly', async () => {
      const testCollectionName = 'temp-test-collection';
      const db = mongoose.connection.db;
      
      // Create collection
      await db.createCollection(testCollectionName);
      
      // Check if collection exists
      const collections = await db.listCollections().toArray();
      const collectionExists = collections.some(
        col => col.name === testCollectionName
      );
      expect(collectionExists).toBe(true);
      
      // Drop collection
      await db.dropCollection(testCollectionName);
      
      // Verify collection is dropped
      const collectionsAfterDrop = await db.listCollections().toArray();
      const collectionStillExists = collectionsAfterDrop.some(
        col => col.name === testCollectionName
      );
      expect(collectionStillExists).toBe(false);
    });
  });
});