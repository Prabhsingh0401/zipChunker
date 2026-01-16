const uploadService = require('../services/uploadService');

/**
 * POST /upload/init
 */
async function initUpload(req, res) {
  try {
    const { filename, total_size, total_chunks, fingerprint } = req.body;

    // Validate inputs
    if (!filename || !total_size || !total_chunks || !fingerprint) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    if (total_size <= 0 || total_chunks <= 0) {
      return res.status(400).json({ error: 'Invalid size or chunk count' });
    }

    const result = await uploadService.initializeUpload(
      filename,
      total_size,
      total_chunks,
      fingerprint
    );

    const statusCode = result.resuming ? 200 : 201;
    res.status(statusCode).json(result);
  } catch (error) {
    console.error('Error in initUpload:', error);
    res.status(500).json({ error: 'Failed to initialize upload' });
  }
}

/**
 * POST /upload/chunk
 */
async function uploadChunk(req, res) {
  try {
    const { uploadId, chunkIndex } = req.body;
    const chunkData = req.file ? req.file.buffer : req.body.chunk;

    // Convert chunkIndex to number
    const chunkIndexNum = parseInt(chunkIndex, 10);

    console.log(`📥 Chunk upload request: uploadId=${uploadId?.substring(0, 8)}, chunkIndex=${chunkIndexNum}, hasData=${!!chunkData}`);

    // Validate inputs
    if (!uploadId || isNaN(chunkIndexNum) || !chunkData) {
      console.error('❌ Missing required fields:', { uploadId: !!uploadId, chunkIndex: !isNaN(chunkIndexNum), chunkData: !!chunkData });
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const result = await uploadService.processChunkUpload(uploadId, chunkIndexNum, chunkData);

    console.log(`Chunk ${chunkIndexNum} processed successfully`);

    if (result.alreadyReceived) {
      return res.status(200).json({
        message: 'Chunk already received',
        chunkIndex: result.chunkIndex,
      });
    }

    res.status(200).json({
      message: 'Chunk received successfully',
      chunkIndex: result.chunkIndex,
    });
  } catch (error) {
    console.error('Error in uploadChunk:', error.message);

    const statusMap = {
      'Upload not found': 404,
      'Upload already finalized or failed': 400,
      'Invalid chunk index': 400,
    };

    const statusCode = statusMap[error.message] || 500;
    res.status(statusCode).json({ error: error.message });
  }
}

/**
 * POST /upload/finalize
 */
async function finalizeUpload(req, res) {
  try {
    const { uploadId } = req.body;

    if (!uploadId) {
      return res.status(400).json({ error: 'Missing uploadId' });
    }

    const result = await uploadService.finalizeUploadProcess(uploadId);

    res.status(200).json({
      message: 'Upload finalized successfully',
      ...result,
    });
  } catch (error) {
    const statusMap = {
      'Upload not found': 404,
      'Upload is already being finalized by another process': 409,
      'Upload already COMPLETED': 200,  // Idempotent response
      'Not all chunks received': 400,
      'Assembled file not found': 500,
      'File size mismatch': 500,
    };

    let statusCode = 500;
    let response = { error: error.message };

    // Check for specific error patterns
    if (error.message.includes('already')) {
      if (error.message.includes('COMPLETED')) {
        // Already finalized - fetch and return the result
        try {
          const status = await uploadService.getUploadProgress(uploadId);
          return res.status(200).json({
            message: 'Upload already completed',
            uploadId: status.uploadId,
            finalHash: status.finalHash,
            zipContents: status.zipContents,
            totalSize: status.totalSize,
            totalChunks: status.totalChunks,
          });
        } catch (e) {
          statusCode = 500;
        }
      } else {
        statusCode = 409;
      }
    } else {
      statusCode = statusMap[error.message] || 500;
    }

    res.status(statusCode).json(response);
  }
}

/**
 * GET /upload/status
 */
async function getUploadStatus(req, res) {
  try {
    const { uploadId } = req.query;

    if (!uploadId) {
      return res.status(400).json({ error: 'Missing uploadId' });
    }

    const result = await uploadService.getUploadProgress(uploadId);
    console.log(`Status for ${uploadId.substring(0, 8)}: ${result.progress.received}/${result.total_chunks} chunks`);
    res.status(200).json(result);
  } catch (error) {
    console.error('Error in getUploadStatus:', error.message);

    if (error.message === 'Upload not found') {
      return res.status(404).json({ error: error.message });
    }

    res.status(500).json({ error: 'Failed to get upload status' });
  }
}

module.exports = {
  initUpload,
  uploadChunk,
  finalizeUpload,
  getUploadStatus,
};
