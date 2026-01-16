const uploadModel = require('../models/uploadModel');
const chunkModel = require('../models/chunkModel');
const fileUtils = require('../utils/fileUtils');
const path = require('path');

const CLEANUP_CONFIG = {
  // Delete uploads that haven't been updated in 24 hours
  INACTIVE_THRESHOLD_HOURS: parseInt(process.env.CLEANUP_THRESHOLD_HOURS || '24'),
  // Run cleanup every 30 minutes
  CLEANUP_INTERVAL_MS: parseInt(process.env.CLEANUP_INTERVAL_MS || '1800000'),
  // Maximum uploads to process per cleanup run
  MAX_PER_RUN: 100,
  // Upload directory
  UPLOADS_DIR: process.env.UPLOADS_DIR || './uploads',
};

/**
 * Clean up a single upload and its files
 */
async function cleanupSingleUpload(upload) {
  try {
    const uploadId = upload._id.toString();
    const filePath = fileUtils.getUploadFilePath(CLEANUP_CONFIG.UPLOADS_DIR, uploadId);

    // Delete the file from disk if it exists
    if (fileUtils.uploadFileExists(filePath)) {
      fileUtils.deleteUploadFile(filePath);
      console.log(`Deleted file: ${filePath}`);
    }

    // Delete chunks from database
    await chunkModel.deleteUploadChunks(uploadId);
    console.log(`Deleted chunks for upload: ${uploadId.substring(0, 8)}`);

    // Delete upload from database
    await uploadModel.deleteUpload(uploadId);
    console.log(`Deleted upload: ${uploadId.substring(0, 8)}`); 
    return {
      success: true,
      uploadId,
      filename: upload.filename,
      fileSize: fileUtils.getUploadFileSize(filePath),
    };
  } catch (error) {
    console.error(`❌ Error cleaning up upload ${upload._id}:`, error.message);
    return {
      success: false,
      uploadId: upload._id.toString(),
      error: error.message,
    };
  }
}

async function runCleanup() {
  try {
    console.log('Starting cleanup of orphaned uploads...');

    const startTime = Date.now();
    let cleaned = 0;
    let failed = 0;
    let totalFreedBytes = 0;

    // Get inactive uploads
    const inactiveUploads = await uploadModel.getInactiveUploads(
      CLEANUP_CONFIG.INACTIVE_THRESHOLD_HOURS
    );

    if (inactiveUploads.length === 0) {
      console.log('No orphaned uploads found');
      return {
        cleaned: 0,
        failed: 0,
        freedBytes: 0,
        duration: Date.now() - startTime,
      };
    }

    console.log(`Found ${inactiveUploads.length} inactive uploads to clean`);

    // Process in batches to avoid overwhelming the system
    const batchSize = Math.min(CLEANUP_CONFIG.MAX_PER_RUN, inactiveUploads.length);
    const uploadsToClean = inactiveUploads.slice(0, batchSize);

    // Clean up each upload
    for (const upload of uploadsToClean) {
      const result = await cleanupSingleUpload(upload);

      if (result.success) {
        cleaned++;
        if (result.fileSize) {
          totalFreedBytes += result.fileSize;
        }
      } else {
        failed++;
      }
    }

    const duration = Date.now() - startTime;
    console.log(`Cleanup complete: ${cleaned} cleaned, ${failed} failed (${duration}ms)`);
    console.log(`Freed ${formatBytes(totalFreedBytes)}`);

    return {
      cleaned,
      failed,
      freedBytes: totalFreedBytes,
      duration,
    };
  } catch (error) {
    console.error('Cleanup service error:', error);
    return {
      cleaned: 0,
      failed: 1,
      freedBytes: 0,
      error: error.message,
    };
  }
}

/**
 * Start automatic cleanup scheduler
 */
function startCleanupScheduler() {
  console.log(
    `Starting cleanup scheduler (every ${Math.round(CLEANUP_CONFIG.CLEANUP_INTERVAL_MS / 60000)} minutes)`
  );

  // Run cleanup immediately on startup
  runCleanup().catch((error) => {
    console.error('Initial cleanup failed:', error);
  });

  // Schedule periodic cleanup
  const cleanupInterval = setInterval(() => {
    runCleanup().catch((error) => {
      console.error('Scheduled cleanup failed:', error);
    });
  }, CLEANUP_CONFIG.CLEANUP_INTERVAL_MS);

  return cleanupInterval;
}

/**
 * Format bytes for display
 */
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}

module.exports = {
  runCleanup,
  startCleanupScheduler,
  CLEANUP_CONFIG,
};
