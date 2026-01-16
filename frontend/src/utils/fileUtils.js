/**
 * File Utilities
 * Chunk generation, fingerprinting, and file processing
 */

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB

/**
 * Calculate file fingerprint for resumption
 */
export function calculateFingerprint(filename, fileSize) {
  return `${filename}-${fileSize}-${Date.now()}`;
}

/**
 * Split file into chunks
 */
export function generateChunks(file) {
  const chunks = [];
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE);

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, file.size);
    chunks.push({
      index: i,
      start,
      end,
      size: end - start,
    });
  }

  return chunks;
}

/**
 * Get chunk data from file
 */
export function getChunkData(file, chunkInfo) {
  return file.slice(chunkInfo.start, chunkInfo.end);
}

/**
 * LocalStorage persistence for upload state
 */
export const uploadStorage = {
  saveUploadState(uploadId, filename, totalChunks, fingerprint) {
    const state = {
      uploadId,
      filename,
      totalChunks,
      fingerprint,
      timestamp: Date.now(),
    };
    localStorage.setItem(`upload_${uploadId}`, JSON.stringify(state));
  },

  getUploadState(uploadId) {
    const data = localStorage.getItem(`upload_${uploadId}`);
    return data ? JSON.parse(data) : null;
  },

  removeUploadState(uploadId) {
    localStorage.removeItem(`upload_${uploadId}`);
  },

  getAllUploads() {
    const uploads = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key.startsWith('upload_')) {
        uploads.push(JSON.parse(localStorage.getItem(key)));
      }
    }
    return uploads;
  },
};

/**
 * Format bytes to human-readable size
 */
export function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * Format duration to human-readable time
 */
export function formatDuration(seconds) {
  if (seconds < 60) return Math.round(seconds) + 's';
  if (seconds < 3600) return Math.round(seconds / 60) + 'm';
  return Math.round(seconds / 3600) + 'h';
}

/**
 * Calculate upload statistics
 */
export function calculateMetrics(totalBytes, uploadedBytes, startTime) {
  const elapsed = (Date.now() - startTime) / 1000;
  const speed = uploadedBytes / elapsed; // bytes per second
  const speedMBps = speed / (1024 * 1024);
  const remaining = totalBytes - uploadedBytes;
  const eta = remaining / speed; // seconds

  return {
    speed,
    speedMBps: speedMBps.toFixed(2),
    eta: isFinite(eta) ? eta : 0,
  };
}
