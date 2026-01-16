const { ObjectId } = require('mongodb');
const db = require('./database');

/**
 * Create a new upload session
 */
async function createUpload(filename, totalSize, totalChunks, fingerprint) {
  const uploadsCollection = db.getDatabase().collection('uploads');

  const upload = {
    filename,
    total_size: totalSize,
    total_chunks: totalChunks,
    fingerprint,
    status: 'UPLOADING',
    final_hash: null,
    zip_contents: null,
    created_at: new Date(),
    updated_at: new Date(),
  };

  const result = await uploadsCollection.insertOne(upload);
  return { id: result.insertedId, ...upload };
}

/**
 * Get an upload by ID
 */
async function getUpload(uploadId) {
  const uploadsCollection = db.getDatabase().collection('uploads');
  return await uploadsCollection.findOne({ _id: new ObjectId(uploadId) });
}

/**
 * Get an upload by filename and fingerprint for resumption
 */
async function findUploadByFingerprint(filename, fingerprint) {
  const uploadsCollection = db.getDatabase().collection('uploads');
  return await uploadsCollection.findOne(
    { filename, fingerprint, status: 'UPLOADING' },
    { sort: { created_at: -1 } }
  );
}

/**
 * Update upload status with double-finalize protection
 */
async function updateUploadStatus(uploadId, status, additionalFields = {}) {
  const uploadsCollection = db.getDatabase().collection('uploads');

  // For finalization, use atomic compare-and-swap to prevent double-finalize
  if (status === 'PROCESSING' || status === 'COMPLETED') {
    const result = await uploadsCollection.updateOne(
      { 
        _id: new ObjectId(uploadId),
        status: 'UPLOADING'  // Only update if currently UPLOADING
      },
      {
        $set: {
          status,
          updated_at: new Date(),
          ...additionalFields,
        },
      }
    );

    // Return true only if the document was actually updated
    return result.modifiedCount > 0;
  }

  // For other status updates, use regular update
  const result = await uploadsCollection.updateOne(
    { _id: new ObjectId(uploadId) },
    {
      $set: {
        status,
        updated_at: new Date(),
        ...additionalFields,
      },
    }
  );

  return result.modifiedCount > 0;
}

/**
 * Finalize upload with hash and ZIP contents
 */
async function finalizeUpload(uploadId, finalHash, zipContents) {
  return await updateUploadStatus(uploadId, 'COMPLETED', {
    final_hash: finalHash,
    zip_contents: zipContents,
  });
}

/**
 * Mark upload as failed
 */
async function markUploadFailed(uploadId, error) {
  return await updateUploadStatus(uploadId, 'FAILED', {
    error: error,
  });
}

/**
 * Get all uploads with a specific status
 */
async function getUploadsByStatus(status) {
  const uploadsCollection = db.getDatabase().collection('uploads');
  return await uploadsCollection.find({ status }).toArray();
}

/**
 * Get inactive uploads (for cleanup)
 */
async function getInactiveUploads(hoursThreshold = 24) {
  const uploadsCollection = db.getDatabase().collection('uploads');
  const cutoffTime = new Date(Date.now() - hoursThreshold * 60 * 60 * 1000);

  return await uploadsCollection
    .find({
      status: 'UPLOADING',
      updated_at: { $lt: cutoffTime },
    })
    .toArray();
}

/**
 * Delete upload
 */
async function deleteUpload(uploadId) {
  const uploadsCollection = db.getDatabase().collection('uploads');
  await uploadsCollection.deleteOne({ _id: new ObjectId(uploadId) });
}

module.exports = {
  createUpload,
  getUpload,
  findUploadByFingerprint,
  updateUploadStatus,
  finalizeUpload,
  markUploadFailed,
  getUploadsByStatus,
  getInactiveUploads,
  deleteUpload,
};
