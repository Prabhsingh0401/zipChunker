const uploadModel = require('../models/uploadModel');
const chunkModel = require('../models/chunkModel');
const fileUtils = require('../utils/fileUtils');

const CHUNK_SIZE = parseInt(process.env.CHUNK_SIZE || '5242880');

/**
 * Initialize or resume an upload
 */
async function initializeUpload(filename, totalSize, totalChunks, fingerprint) {
  // Try to find existing upload
  let upload = await uploadModel.findUploadByFingerprint(filename, fingerprint);

  if (upload) {
    // Resume existing upload
    const successfulChunks = await chunkModel.getSuccessfulChunkIndices(upload._id.toString());
    return {
      uploadId: upload._id.toString(),
      resuming: true,
      successfulChunks,
    };
  }

  // Create new upload
  upload = await uploadModel.createUpload(filename, totalSize, totalChunks, fingerprint);
  await chunkModel.createChunkRecords(upload.id, totalChunks);

  return {
    uploadId: upload.id.toString(),
    resuming: false,
    successfulChunks: [],
  };
}

/**
 * Process a chunk upload with idempotency protection
 */
async function processChunkUpload(uploadId, chunkIndex, chunkData) {
  // Get upload
  const upload = await uploadModel.getUpload(uploadId);
  if (!upload) {
    throw new Error('Upload not found');
  }

  // Check if upload is still in progress
  if (upload.status !== 'UPLOADING') {
    throw new Error('Upload already finalized or failed');
  }

  // Validate chunk index
  if (chunkIndex < 0 || chunkIndex >= upload.total_chunks) {
    throw new Error('Invalid chunk index');
  }

  // Get chunks for this upload
  const chunks = await chunkModel.getUploadChunks(uploadId);
  const chunk = chunks.find(c => c.chunk_index === chunkIndex);

  if (!chunk) {
    throw new Error('Chunk record not found');
  }

  // Check if chunk is already successfully received (idempotency)
  if (chunk.status === 'SUCCESS') {
    return {
      alreadyReceived: true,
      chunkIndex,
    };
  }

  // Calculate offset
  const offset = chunkIndex * CHUNK_SIZE;

  // Get file path
  const uploadsDir = process.env.UPLOADS_DIR || './uploads';
  fileUtils.ensureUploadsDir(uploadsDir);
  const filePath = fileUtils.getUploadFilePath(uploadsDir, uploadId);

  // Write chunk to file using streaming I/O with offset
  try {
    await fileUtils.writeChunkToFile(filePath, chunkData, offset);
  } catch (error) {
    throw new Error(`Failed to write chunk ${chunkIndex}: ${error.message}`);
  }

  // Mark chunk as successful
  const marked = await chunkModel.markChunkSuccess(uploadId, chunkIndex);
  if (!marked) {
    throw new Error('Failed to mark chunk as successful');
  }

  return {
    alreadyReceived: false,
    chunkIndex,
  };
}

/**
 * Finalize an upload with double-finalize protection
 */
async function finalizeUploadProcess(uploadId) {
  // Get upload
  const upload = await uploadModel.getUpload(uploadId);
  if (!upload) {
    throw new Error('Upload not found');
  }

  // Check if already finalized
  if (upload.status !== 'UPLOADING') {
    throw new Error(`Upload already ${upload.status.toLowerCase()}`);
  }

  // Check if all chunks are received
  const allReceived = await chunkModel.areAllChunksReceived(uploadId);
  if (!allReceived) {
    throw new Error('Not all chunks received');
  }

  // Attempt to transition to PROCESSING (atomic operation prevents double-finalize)
  const statusUpdated = await uploadModel.updateUploadStatus(uploadId, 'PROCESSING');
  if (!statusUpdated) {
    // Another process already started finalization
    throw new Error('Upload is already being finalized by another process');
  }

  try {
    // Get file path
    const uploadsDir = process.env.UPLOADS_DIR || './uploads';
    const filePath = fileUtils.getUploadFilePath(uploadsDir, uploadId);

    // Validate file exists and has correct size
    if (!fileUtils.uploadFileExists(filePath)) {
      throw new Error('Assembled file not found');
    }

    const fileSize = fileUtils.getUploadFileSize(filePath);
    if (fileSize !== upload.total_size) {
      throw new Error(`File size mismatch: expected ${upload.total_size}, got ${fileSize}`);
    }

    // Calculate SHA-256 hash
    const finalHash = await fileUtils.hashFileStream(filePath);

    // Peek ZIP contents
    let zipContents = [];
    try {
      zipContents = await fileUtils.peekZipContents(filePath);
    } catch (error) {
      console.warn('Warning: Could not peek ZIP contents:', error.message);
    }

    // Mark upload as COMPLETED
    await uploadModel.finalizeUpload(uploadId, finalHash, zipContents);

    return {
      uploadId,
      finalHash,
      zipContents,
      totalSize: upload.total_size,
      totalChunks: upload.total_chunks,
    };
  } catch (error) {
    // Revert status back to UPLOADING on error
    await uploadModel.updateUploadStatus(uploadId, 'UPLOADING');
    throw error;
  }
}

/**
 * Get upload status with progress
 */
async function getUploadProgress(uploadId) {
  // Get upload
  const upload = await uploadModel.getUpload(uploadId);
  if (!upload) {
    throw new Error('Upload not found');
  }

  // Get chunk states
  const chunks = await chunkModel.getUploadChunks(uploadId);
  const successfulChunks = chunks.filter(c => c.status === 'SUCCESS');
  const pendingChunks = chunks.filter(c => c.status === 'PENDING');
  const failedChunks = chunks.filter(c => c.status === 'FAILED');

  const progress = {
    received: successfulChunks.length,
    pending: pendingChunks.length,
    failed: failedChunks.length,
    total: chunks.length,
    percentage: Math.round((successfulChunks.length / chunks.length) * 100),
  };

  return {
    uploadId,
    filename: upload.filename,
    status: upload.status,
    totalSize: upload.total_size,
    totalChunks: upload.total_chunks,
    progress,
    finalHash: upload.final_hash,
    zipContents: upload.zip_contents,
    createdAt: upload.created_at,
    updatedAt: upload.updated_at,
    successfulChunks: successfulChunks.map(c => c.chunk_index),
    pendingChunks: pendingChunks.map(c => c.chunk_index),
    failedChunks: failedChunks.map(c => c.chunk_index),
  };
}

module.exports = {
  initializeUpload,
  processChunkUpload,
  finalizeUploadProcess,
  getUploadProgress,
};
