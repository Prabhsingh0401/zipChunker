const { ObjectId } = require('mongodb');
const db = require('./database');

/**
 * Create chunk records for an upload
 */
async function createChunkRecords(uploadId, totalChunks) {
  const chunksCollection = db.getDatabase().collection('chunks');

  const chunks = Array.from({ length: totalChunks }, (_, i) => ({
    upload_id: new ObjectId(uploadId),
    chunk_index: i,
    status: 'PENDING',
    received_at: null,
  }));

  await chunksCollection.insertMany(chunks);
}

/**
 * Get all chunks for an upload
 */
async function getUploadChunks(uploadId) {
  const chunksCollection = db.getDatabase().collection('chunks');
  return await chunksCollection
    .find({ upload_id: new ObjectId(uploadId) })
    .sort({ chunk_index: 1 })
    .toArray();
}

/**
 * Get successfully uploaded chunk indices
 */
async function getSuccessfulChunkIndices(uploadId) {
  const chunksCollection = db.getDatabase().collection('chunks');
  const chunks = await chunksCollection
    .find({ upload_id: new ObjectId(uploadId), status: 'SUCCESS' })
    .project({ chunk_index: 1 })
    .toArray();

  return chunks.map(c => c.chunk_index);
}

/**
 * Mark a chunk as successfully received
 */
async function markChunkSuccess(uploadId, chunkIndex) {
  const chunksCollection = db.getDatabase().collection('chunks');

  const result = await chunksCollection.updateOne(
    { upload_id: new ObjectId(uploadId), chunk_index: chunkIndex },
    {
      $set: {
        status: 'SUCCESS',
        received_at: new Date(),
      },
    }
  );

  return result.matchedCount > 0;
}

/**
 * Check if all chunks are successfully received
 */
async function areAllChunksReceived(uploadId) {
  const chunksCollection = db.getDatabase().collection('chunks');

  const pendingCount = await chunksCollection.countDocuments({
    upload_id: new ObjectId(uploadId),
    status: 'PENDING',
  });

  return pendingCount === 0;
}

/**
 * Delete chunks for an upload
 */
async function deleteUploadChunks(uploadId) {
  const chunksCollection = db.getDatabase().collection('chunks');
  await chunksCollection.deleteMany({ upload_id: new ObjectId(uploadId) });
}

module.exports = {
  createChunkRecords,
  getUploadChunks,
  getSuccessfulChunkIndices,
  markChunkSuccess,
  areAllChunksReceived,
  deleteUploadChunks,
};
