const fileUtils = require('./src/utils/fileUtils');

// Re-export file utilities
module.exports = {
  hashFileStream: (filePath) => fileUtils.hashFileStream(filePath),
  hashBuffer: (buffer) => fileUtils.hashBuffer(buffer),
  peekZipContents: (filePath) => fileUtils.peekZipContents(filePath),
  ensureUploadsDir: (uploadsDir) => fileUtils.ensureUploadsDir(uploadsDir),
  getUploadFilePath: (uploadsDir, uploadId) =>
    fileUtils.getUploadFilePath(uploadsDir, uploadId),
  writeChunkToFile: (filePath, chunkData, offset) =>
    fileUtils.writeChunkToFile(filePath, chunkData, offset),
  validateChunk: (chunkData, chunkHash) => fileUtils.validateChunk(chunkData, chunkHash),
  deleteUploadFile: (filePath) => fileUtils.deleteUploadFile(filePath),
  uploadFileExists: (filePath) => fileUtils.uploadFileExists(filePath),
  getUploadFileSize: (filePath) => fileUtils.getUploadFileSize(filePath),
};
