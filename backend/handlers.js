const uploadController = require('./src/controllers/uploadController');

/**
 * POST /upload/init
 */
async function initUpload(req, res) {
  return uploadController.initUpload(req, res);
}

/**
 * POST /upload/chunk
 */
async function uploadChunk(req, res) {
  return uploadController.uploadChunk(req, res);
}

/**
 * POST /upload/finalize
 */
async function finalizeUpload(req, res) {
  return uploadController.finalizeUpload(req, res);
}

/**
 * GET /upload/status
 */
async function getUploadStatus(req, res) {
  return uploadController.getUploadStatus(req, res);
}

module.exports = {
  initUpload,
  uploadChunk,
  finalizeUpload,
  getUploadStatus,
};
