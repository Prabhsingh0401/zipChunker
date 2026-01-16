const database = require('./src/models/database');
const uploadModel = require('./src/models/uploadModel');
const chunkModel = require('./src/models/chunkModel');

// Re-export database functions
module.exports = {
  // Database connection
  connect: () => database.connect(),
  disconnect: () => database.disconnect(),
  getDatabase: () => database.getDatabase(),

  // Upload model operations
  createUpload: (filename, totalSize, totalChunks, fingerprint) =>
    uploadModel.createUpload(filename, totalSize, totalChunks, fingerprint),
  getUpload: (uploadId) => uploadModel.getUpload(uploadId),
  findUploadByFingerprint: (filename, fingerprint) =>
    uploadModel.findUploadByFingerprint(filename, fingerprint),
  updateUploadStatus: (uploadId, status, additionalFields) =>
    uploadModel.updateUploadStatus(uploadId, status, additionalFields),
  finalizeUpload: (uploadId, finalHash, zipContents) =>
    uploadModel.finalizeUpload(uploadId, finalHash, zipContents),
  markUploadFailed: (uploadId, error) => uploadModel.markUploadFailed(uploadId, error),
  getUploadsByStatus: (status) => uploadModel.getUploadsByStatus(status),
  getInactiveUploads: (hoursThreshold) => uploadModel.getInactiveUploads(hoursThreshold),
  deleteUpload: (uploadId) => uploadModel.deleteUpload(uploadId),

  // Chunk model operations
  createChunkRecords: (uploadId, totalChunks) =>
    chunkModel.createChunkRecords(uploadId, totalChunks),
  getUploadChunks: (uploadId) => chunkModel.getUploadChunks(uploadId),
  getSuccessfulChunkIndices: (uploadId) => chunkModel.getSuccessfulChunkIndices(uploadId),
  markChunkSuccess: (uploadId, chunkIndex) =>
    chunkModel.markChunkSuccess(uploadId, chunkIndex),
  areAllChunksReceived: (uploadId) => chunkModel.areAllChunksReceived(uploadId),
  deleteUploadChunks: (uploadId) => chunkModel.deleteUploadChunks(uploadId),
};

