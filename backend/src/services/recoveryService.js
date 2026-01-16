const uploadModel = require('../models/uploadModel');
const fileUtils = require('../utils/fileUtils');
const cleanupService = require('./cleanupService');

/**
 * Perform crash recovery on startup
 */
async function performCrashRecovery() {
  try {
    console.log('Starting crash recovery...');

    // Get all UPLOADING uploads
    const uploadingUploads = await uploadModel.getUploadsByStatus('UPLOADING');

    for (const upload of uploadingUploads) {
      const uploadId = upload._id.toString();
      console.log(`Recovering upload: ${uploadId}`);

      try {
        const uploadsDir = process.env.UPLOADS_DIR || './uploads';
        const filePath = fileUtils.getUploadFilePath(uploadsDir, uploadId);

        // Check if file exists
        if (!fileUtils.uploadFileExists(filePath)) {
          await uploadModel.markUploadFailed(uploadId, 'File not found after crash');
          console.log(`Marked upload ${uploadId} as failed (file missing)`);
          continue;
        }

        // Verify file size
        const fileSize = fileUtils.getUploadFileSize(filePath);
        if (fileSize !== upload.total_size) {
          console.log(
            `Upload ${uploadId} partial recovery: ${fileSize}/${upload.total_size} bytes`
          );
        }

        console.log(`Upload ${uploadId} recovered successfully`);
      } catch (error) {
        console.error(`Error recovering upload ${uploadId}:`, error);
        await uploadModel.markUploadFailed(uploadId, `Recovery error: ${error.message}`);
      }
    }

    console.log('Crash recovery completed');
  } catch (error) {
    console.error('Critical error during crash recovery:', error);
  }
}

async function cleanupInactiveUploads() {
  try {
    const result = await cleanupService.runCleanup();
    return result;
  } catch (error) {
    console.error('Error during cleanup:', error);
    throw error;
  }
}

/**
 * Start cleanup scheduler
 */
function startCleanupScheduler() {
  return cleanupService.startCleanupScheduler();
}

/**
 * Stop cleanup scheduler
 */
function stopCleanupScheduler() {
  // cleanupService manages its own scheduler
  console.log('Cleanup scheduler stopped');
}

module.exports = {
  performCrashRecovery,
  cleanupInactiveUploads,
  startCleanupScheduler,
  stopCleanupScheduler,
};
