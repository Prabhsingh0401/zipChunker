/**
 * Upload API Service
 * Handles communication with backend upload endpoints
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/**
 * Initialize upload session
 */
export async function initUpload(filename, totalSize, totalChunks, fingerprint) {
  const response = await fetch(`${API_BASE_URL}/upload/init`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename,
      total_size: totalSize,
      total_chunks: totalChunks,
      fingerprint,
    }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to initialize upload');
  }

  return response.json();
}

/**
 * Upload a single chunk
 */
export async function uploadChunk(uploadId, chunkIndex, chunkData) {
  try {
    const formData = new FormData();
    formData.append('uploadId', uploadId);
    formData.append('chunkIndex', chunkIndex.toString());
    
    // chunkData should be a Blob from file.slice()
    const blob = chunkData instanceof Blob ? chunkData : new Blob([chunkData]);
    formData.append('file', blob, `chunk-${chunkIndex}.bin`);

    console.log(`Uploading chunk ${chunkIndex} for upload ${uploadId.substring(0, 8)}...`);

    const response = await fetch(`${API_BASE_URL}/upload/chunk`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || `HTTP ${response.status}`);
    }

    const data = await response.json();
    console.log(`✓ Chunk ${chunkIndex} uploaded successfully`);
    return data;
  } catch (err) {
    console.error(`✗ Failed to upload chunk ${chunkIndex}:`, err.message);
    throw err;
  }
}

/**
 * Finalize upload
 */
export async function finalizeUpload(uploadId) {
  const response = await fetch(`${API_BASE_URL}/upload/finalize`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ uploadId }),
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to finalize upload');
  }

  return response.json();
}

/**
 * Get upload status
 */
export async function getUploadStatus(uploadId) {
  const response = await fetch(`${API_BASE_URL}/upload/status?uploadId=${uploadId}`);

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || 'Failed to get upload status');
  }

  return response.json();
}

/**
 * Health check
 */
export async function healthCheck() {
  try {
    const response = await fetch(`${API_BASE_URL}/health`);
    return response.ok;
  } catch {
    return false;
  }
}
