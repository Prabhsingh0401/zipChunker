const express = require('express');
const multer = require('multer');
const uploadController = require('../controllers/uploadController');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max
  },
});

/**
 * POST /upload/init
 * Initialize or resume an upload session
 */
router.post('/init', uploadController.initUpload);

/**
 * POST /upload/chunk
 * Upload a single chunk
 */
router.post('/chunk', upload.single('file'), uploadController.uploadChunk);

/**
 * POST /upload/finalize
 * Finalize and verify the upload
 */
router.post('/finalize', uploadController.finalizeUpload);

/**
 * GET /upload/status
 * Get upload progress and chunk states
 */
router.get('/status', uploadController.getUploadStatus);

module.exports = router;
