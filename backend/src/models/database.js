const { MongoClient } = require('mongodb');

let client = null;
let db = null;

/**
 * Connect to MongoDB
 */
async function connect() {
  if (client) return db;

  const mongoUrl = process.env.MONGO_URL || 'mongodb://localhost:27017';
  const dbName = process.env.DB_NAME || 'zipChunker';

  client = new MongoClient(mongoUrl);
  await client.connect();
  db = client.db(dbName);

  // Create indexes for optimal query performance
  await createIndexes();

  console.log(`Connected to MongoDB: ${dbName}`);
  return db;
}

/**
 * Create necessary indexes
 */
async function createIndexes() {
  const uploadsCollection = db.collection('uploads');
  const chunksCollection = db.collection('chunks');

  // Index for uploads
  await uploadsCollection.createIndex({ created_at: 1 });
  await uploadsCollection.createIndex({ status: 1 });

  // Indexes for chunks
  await chunksCollection.createIndex({ upload_id: 1, chunk_index: 1 }, { unique: true });
  await chunksCollection.createIndex({ upload_id: 1 });
  await chunksCollection.createIndex({ status: 1 });
}

/**
 * Get database instance
 */
function getDatabase() {
  return db;
}

/**
 * Close database connection
 */
async function disconnect() {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }
}

module.exports = {
  connect,
  disconnect,
  getDatabase,
};
