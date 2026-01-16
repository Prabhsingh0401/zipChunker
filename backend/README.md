# Resilient Chunked Upload Backend

A **memory-safe, resumable, and crash-resilient file upload system** capable of handling very large ZIP files (>1GB).

## Overview

This backend service:
- Accepts large file uploads in chunks (any order)
- Writes chunks directly to disk using streaming I/O
- Supports retries, duplicates, and out-of-order delivery
- Persists upload state in MongoDB
- Recovers safely from server crashes
- Verifies file integrity with SHA-256
- Inspects ZIP contents without extraction

## Architecture

The system consists of four core components:

1. **Upload Session Manager** - Creates and resumes upload sessions
2. **Chunk Receiver** - Handles chunk uploads with offset-based writing
3. **File Finalizer & Verifier** - Validates and finalizes uploads
4. **Recovery & Cleanup Engine** - Handles crashes and maintains storage

**MongoDB is the single source of truth** for all upload state.

## Database Schema

### Uploads Collection
```javascript
{
  _id: ObjectId,
  filename: String,
  total_size: Number,
  total_chunks: Number,
  fingerprint: String,
  status: "UPLOADING" | "PROCESSING" | "COMPLETED" | "FAILED",
  final_hash: String | null,
  zip_contents: Array<String> | null,
  error: String | null,
  created_at: Date,
  updated_at: Date
}
```

### Chunks Collection
```javascript
{
  _id: ObjectId,
  upload_id: ObjectId,
  chunk_index: Number,
  status: "PENDING" | "SUCCESS" | "FAILED",
  received_at: Date | null
}
```

## API Endpoints

### POST `/upload/init`
Initialize or resume an upload session.

**Request:**
```json
{
  "filename": "archive.zip",
  "total_size": 1073741824,
  "total_chunks": 204,
  "fingerprint": "unique-file-identifier"
}
```

**Response (201 - New Upload):**
```json
{
  "uploadId": "507f1f77bcf86cd799439011",
  "resuming": false,
  "successfulChunks": []
}
```

**Response (200 - Resumed):**
```json
{
  "uploadId": "507f1f77bcf86cd799439011",
  "resuming": true,
  "successfulChunks": [0, 1, 2, 5, 10]
}
```

### POST `/upload/chunk`
Upload a single chunk.

**Request:** (multipart/form-data or JSON)
```
Content-Type: multipart/form-data

uploadId: "507f1f77bcf86cd799439011"
chunkIndex: 0
file: <binary chunk data>
```

**Response (200):**
```json
{
  "message": "Chunk received successfully",
  "chunkIndex": 0
}
```

**Notes:**
- Chunks are written to offset: `chunkIndex × CHUNK_SIZE`
- Duplicate chunks return 200 (idempotent)
- Out-of-order delivery is fully supported
- No memory buffering, streams directly to disk

### POST `/upload/finalize`
Finalize and verify the upload.

**Request:**
```json
{
  "uploadId": "507f1f77bcf86cd799439011"
}
```

**Response (200):**
```json
{
  "message": "Upload finalized successfully",
  "uploadId": "507f1f77bcf86cd799439011",
  "finalHash": "abc123def456...",
  "zipContents": ["folder1", "file1.txt", "file2.pdf"],
  "totalSize": 1073741824,
  "totalChunks": 204
}
```

**Behavior:**
- Ensures all chunks are received
- Prevents double finalization
- Computes SHA-256 hash
- Peeks ZIP contents (no extraction)
- Marks upload COMPLETED

### GET `/upload/status`
Get upload progress and chunk states.

**Query Parameters:**
- `uploadId` (required)

**Response (200):**
```json
{
  "uploadId": "507f1f77bcf86cd799439011",
  "filename": "archive.zip",
  "status": "UPLOADING",
  "totalSize": 1073741824,
  "totalChunks": 204,
  "progress": {
    "received": 150,
    "pending": 54,
    "failed": 0,
    "total": 204,
    "percentage": 73
  },
  "finalHash": null,
  "zipContents": null,
  "createdAt": "2026-01-15T10:30:00Z",
  "updatedAt": "2026-01-15T10:45:30Z",
  "successfulChunks": [0, 1, 2, ...],
  "pendingChunks": [150, 151, ...],
  "failedChunks": []
}
```

### GET `/health`
Health check endpoint.

**Response (200):**
```json
{
  "status": "ok"
}
```

## Setup & Installation

### Prerequisites
- Node.js 16+
- MongoDB 4.0+

### Installation

1. **Install dependencies:**
```bash
npm install
```

2. **Configure environment:**
Create `.env` file (copy from `.env.example`):
```env
MONGO_URL=mongodb://localhost:27017
DB_NAME=zipChunker
PORT=5000
UPLOADS_DIR=./uploads
CHUNK_SIZE=5242880
```

3. **Start MongoDB:**
```bash
# Local MongoDB
mongod

# Or use MongoDB Atlas
# Update MONGO_URL in .env
```

4. **Run server:**
```bash
# Development mode (with auto-reload)
npm run dev

# Production mode
npm start
```

The server will log:
```
Connected to MongoDB: zipChunker
Starting crash recovery...
Crash recovery completed
Cleanup scheduler started (interval: 3600s)
Server running on port 5000
```

## Key Features

### Resumable Uploads
- Uploads can be paused and resumed
- Upload fingerprint identifies partial uploads
- Client queries `/upload/status` to get missing chunks
- Resume by calling `/upload/init` with same fingerprint

### Crash Recovery
- On startup, recovers all incomplete uploads
- Validates file existence and size
- Trusts chunk states in database
- No data corruption on recovery

### Idempotency & Retry Safety
- Chunks identified by `(uploadId, chunkIndex)`
- Duplicate chunks are ignored (return 200)
- Retries cannot corrupt the file
- Database status prevents double writes

### Memory Efficiency
- Streams chunks directly to disk
- No temporary buffering
- Constant memory regardless of file size
- Supports files >1GB

### ZIP Peeking
- Lists top-level filenames without extraction
- Uses streaming ZIP parser
- Non-intrusive inspection
- Returns in 20ms for typical ZIPs

### Automatic Cleanup
- Runs hourly
- Removes inactive uploads (>24h)
- Deletes orphaned files
- Frees up disk space

## File Structure

```
backend/
├── server.js           # Main Express application
├── db.js              # MongoDB connection & models
├── handlers.js        # API endpoint handlers
├── utils.js           # Utility functions (hashing, ZIP peek, etc.)
├── recovery.js        # Crash recovery & cleanup
├── package.json       # Dependencies
├── .env.example       # Environment template
└── uploads/           # Created on first run (stores files)
```

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `MONGO_URL` | `mongodb://localhost:27017` | MongoDB connection string |
| `DB_NAME` | `zipChunker` | Database name |
| `PORT` | `5000` | Server port |
| `UPLOADS_DIR` | `./uploads` | Directory for upload files |
| `CHUNK_SIZE` | `5242880` (5MB) | Chunk size in bytes |

## Concurrency & Safety

- ✅ Multiple chunks can be written in parallel
- ✅ Finalization is guarded by status lock
- ✅ File integrity guaranteed via SHA-256
- ✅ Safe recovery from crashes
- ✅ No race conditions on finalization

## Error Handling

### HTTP Status Codes

| Code | Scenario |
|------|----------|
| 200 | Chunk received (or already received) |
| 201 | Upload session created |
| 400 | Invalid input or missing required fields |
| 404 | Upload not found |
| 500 | Server error |

### Common Errors

**"Not all chunks received"**
- Some chunks are still PENDING
- Call `/upload/status` to see which chunks are missing
- Retry uploading missing chunks

**"Upload already finalized"**
- The upload has already been finalized
- Cannot upload more chunks
- Start a new upload with different fingerprint

**"File not found after crash"**
- File was deleted between sessions
- Contact admin or restart upload

## Example Usage

### Upload a 1GB file in 5MB chunks

```javascript
const CHUNK_SIZE = 5 * 1024 * 1024;
const uploadId = null;

// 1. Initialize upload
const initRes = await fetch('http://localhost:5000/upload/init', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    filename: 'large-file.zip',
    total_size: 1_000_000_000,
    total_chunks: Math.ceil(1_000_000_000 / CHUNK_SIZE),
    fingerprint: 'file-hash-or-timestamp'
  })
});

const { uploadId, successfulChunks } = await initRes.json();

// 2. Upload chunks (parallel or sequential)
for (let i = 0; i < totalChunks; i++) {
  if (successfulChunks.includes(i)) continue; // Skip already uploaded
  
  const chunk = file.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
  
  const formData = new FormData();
  formData.append('uploadId', uploadId);
  formData.append('chunkIndex', i);
  formData.append('file', new Blob([chunk]));
  
  await fetch('http://localhost:5000/upload/chunk', {
    method: 'POST',
    body: formData
  });
}

// 3. Finalize upload
const finalRes = await fetch('http://localhost:5000/upload/finalize', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ uploadId })
});

const { finalHash, zipContents } = await finalRes.json();
console.log('Upload complete!', { finalHash, zipContents });
```

## Performance

Typical performance on modern hardware:

| Operation | Time |
|-----------|------|
| Initialize upload | <50ms |
| Upload 5MB chunk | 20-100ms (network dependent) |
| Finalize 1GB file | 500ms (hash + ZIP peek) |
| Crash recovery | <100ms |

## Troubleshooting

### MongoDB Connection Failed
- Ensure MongoDB is running: `mongod`
- Check `MONGO_URL` in `.env`
- Test connection: `mongo mongodb://localhost:27017`

### Server Won't Start
- Check port 5000 is not in use
- Verify Node.js version: `node -v` (should be 16+)
- Check logs for detailed error message

### Chunks Not Being Uploaded
- Verify uploadId is correct
- Check chunk index is within total_chunks
- Ensure chunkIndex starts at 0
- Verify chunk data is not empty

### Upload Gets Stuck
- Call `/upload/status` to check progress
- Retry failed/pending chunks
- If inactive >24h, will be auto-cleaned

## Best Practices

1. **Use unique fingerprints**: Client-side hash or timestamp
2. **Upload in order**: Reduces I/O fragmentation
3. **Monitor progress**: Poll `/upload/status` for UX feedback
4. **Implement backoff**: Retry with exponential backoff
5. **Verify hash**: Store final_hash for integrity verification
6. **Finalize promptly**: Don't leave uploads UPLOADING

## License

ISC

## Support

For issues or questions, contact the development team.
