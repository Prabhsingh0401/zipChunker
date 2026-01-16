const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const unzipper = require('unzipper');

/**
 * Calculate SHA-256 hash of a file stream
 */
async function hashFileStream(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);

    stream.on('data', chunk => {
      hash.update(chunk);
    });

    stream.on('end', () => {
      resolve(hash.digest('hex'));
    });

    stream.on('error', reject);
  });
}

/**
 * Calculate SHA-256 hash of a buffer
 */
function hashBuffer(buffer) {
  return crypto
    .createHash('sha256')
    .update(buffer)
    .digest('hex');
}

/**
 * Extract top-level filenames from a ZIP file without extracting
 */
async function peekZipContents(filePath) {
  return new Promise((resolve, reject) => {
    const contents = [];

    fs.createReadStream(filePath)
      .pipe(unzipper.Parse())
      .on('entry', entry => {
        const fileName = entry.path;
        if (!fileName.endsWith('/')) {
          const topLevel = fileName.split('/')[0];
          if (topLevel && !contents.includes(topLevel)) {
            contents.push(topLevel);
          }
        }
        entry.autodrain();
      })
      .on('error', reject)
      .on('close', () => {
        resolve(contents.sort());
      });
  });
}

/**
 * Ensure uploads directory exists
 */
function ensureUploadsDir(uploadsDir) {
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
}

/**
 * Get file path for an upload
 */
function getUploadFilePath(uploadsDir, uploadId) {
  return path.join(uploadsDir, `${uploadId}.zip`);
}


async function writeChunkToFile(filePath, chunkData, offset) {
  return new Promise((resolve, reject) => {
    // Ensure file has enough space by checking/creating if necessary
    if (!fs.existsSync(filePath)) {
      // File doesn't exist, create it with proper size
      fs.writeFileSync(filePath, '');
    }

    // Use createWriteStream with start offset for memory-efficient writing
    const writeStream = fs.createWriteStream(filePath, {
      flags: 'r+',  // Open for reading and writing
      start: offset,
    });

    writeStream.on('finish', () => {
      resolve();
    });

    writeStream.on('error', (error) => {
      if (error.code === 'ENOENT') {
        // File doesn't exist, create it first
        const fd = fs.openSync(filePath, 'w');
        fs.closeSync(fd);

        // Retry the write
        const retryStream = fs.createWriteStream(filePath, {
          flags: 'r+',
          start: offset,
        });

        retryStream.on('finish', resolve);
        retryStream.on('error', reject);
        retryStream.write(chunkData);
        retryStream.end();
      } else {
        reject(error);
      }
    });

    // Write chunk data - if chunkData is a Buffer or Buffer-like
    if (Buffer.isBuffer(chunkData)) {
      writeStream.write(chunkData);
    } else if (chunkData instanceof Uint8Array) {
      writeStream.write(Buffer.from(chunkData));
    } else {
      writeStream.write(chunkData);
    }

    writeStream.end();
  });
}

/**
 * Validate chunk integrity (optional fingerprinting)
 */
function validateChunk(chunkData, chunkHash = null) {
  if (chunkHash) {
    const actualHash = hashBuffer(chunkData);
    return actualHash === chunkHash;
  }
  return true;
}

/**
 * Delete upload file
 */
function deleteUploadFile(filePath) {
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

/**
 * Check if upload file exists
 */
function uploadFileExists(filePath) {
  return fs.existsSync(filePath);
}

/**
 * Get upload file size
 */
function getUploadFileSize(filePath) {
  if (!fs.existsSync(filePath)) {
    return 0;
  }
  const stats = fs.statSync(filePath);
  return stats.size;
}

module.exports = {
  hashFileStream,
  hashBuffer,
  peekZipContents,
  ensureUploadsDir,
  getUploadFilePath,
  writeChunkToFile,
  validateChunk,
  deleteUploadFile,
  uploadFileExists,
  getUploadFileSize,
};
