# ZipChunker - Large File Upload System

A production-ready system for uploading large ZIP files (>1GB) with chunking, resumability, and robust error handling.

## Features

### Frontend
- Chunked Uploads: Splits large files into 5MB chunks using Blob.slice() API
- Concurrent Uploads: Maximum 3 concurrent chunks at a time
- Resumability: Automatic resume after page refresh or network disconnect
- Progress Tracking: 
  - Global progress bar (0-100%)
  - Chunk status grid (Pending/Uploading/Success/Failed)
  - Live metrics (MB/s upload speed, ETA)
- Modern UI: Built with React 19, Tailwind CSS 3, Lucide React icons
- Network Resilience: Exponential backoff retry logic (1s → 2s → 4s)

### Backend
- Streaming I/O: Uses `fs.createWriteStream` with offset positions to avoid memory bloat
- Idempotency: Handles duplicate chunk uploads without file corruption
- File Integrity: SHA-256 hash calculation on finalization
- ZIP Inspection: Lists top-level ZIP contents without full extraction
- Atomic Finalization: Double-finalize protection via atomic database operations
- Automatic Cleanup: Removes orphaned uploads inactive for 24+ hours
- Crash Recovery: Recovers incomplete uploads on server restart

### Database
- MongoDB (replaces MySQL): Tracks upload state and chunk completion
- Uploads Table: id, filename, total_size, total_chunks, status, final_hash, zip_contents
- Chunks Table: upload_id, chunk_index, status, received_at

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     React Frontend                           │
│  - File selection & chunking                                │
│  - Real-time progress tracking                              │
│  - Resumable upload management                              │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       │ REST API
                       │
┌──────────────────────▼──────────────────────────────────────┐
│                   Node.js Backend                            │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ Upload Controller                                    │   │
│  │ - POST /upload/init      (initialize)               │   │
│  │ - POST /upload/chunk     (receive chunk)            │   │
│  │ - POST /upload/finalize  (complete upload)          │   │
│  │ - GET  /upload/status    (check progress)           │   │
│  └─────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ Services                                             │   │
│  │ - Upload Service (orchestration)                    │   │
│  │ - Cleanup Service (orphan removal)                  │   │
│  │ - Recovery Service (crash recovery)                 │   │
│  │ - File Utils (streaming, hashing, ZIP peek)         │   │
│  └─────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ Uploads Directory (/uploads)                        │   │
│  │ - Temporary chunk storage                           │   │
│  │ - Assembled ZIP files                               │   │
│  └─────────────────────────────────────────────────────┘   │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       │ Queries
                       │
┌──────────────────────▼──────────────────────────────────────┐
│              MongoDB (Database)                             │
│  - Uploads collection (status, progress)                   │
│  - Chunks collection (chunk tracking)                      │
└─────────────────────────────────────────────────────────────┘
```

## Quick Start with Docker

### Prerequisites
- Docker Desktop installed and running
- Docker Compose (included with Docker Desktop)
- 2GB+ disk space for uploads
- Windows 10+, macOS, or Linux

### Installation

1. Install Docker Desktop from https://www.docker.com/products/docker-desktop
2. Clone or extract this project
3. Open terminal in project root

### Run All Services with One Command

```bash
docker-compose up -d
```

This command will:
- Start MongoDB database on port 27017
- Start Node.js backend on port 5000
- Start React frontend on port 5173
- Create persistent volumes for data
- Set up internal networking between services

All services automatically connect and are ready to use.

### Access the Application

Open your browser to these URLs:

- Frontend Application: http://localhost:5173
- Backend API: http://localhost:5000
- MongoDB Database: mongodb://localhost:27017

### Verify Services are Running

```bash
# Check all containers are running
docker-compose ps

# Should show:
# - zipchunker_mongodb (healthy)
# - zipchunker_backend (running)
# - zipchunker_frontend (running)
```

### View Live Logs

```bash
# View all logs
docker-compose logs -f

# View specific service
docker-compose logs -f backend
docker-compose logs -f frontend
docker-compose logs -f mongodb
```

### Stop All Services

```bash
# Stop but keep data
docker-compose down

# Stop and remove all data
docker-compose down -v
```

## Docker Configuration Details

**MongoDB Container**: Official MongoDB 7.0.0, port 27017, persistent storage
**Backend Container**: Node.js 18 Alpine, Dockerfile.dev, hot-reload via nodemon, port 5000
**Frontend Container**: Node.js 18 Alpine, Vite dev server, hot-reload, port 5173

### How Docker Networking Works
Inside Docker: `frontend → http://backend:5000` | `backend → mongodb://mongodb:27017`
From browser: `http://localhost:5173` (frontend), `http://localhost:5000` (backend)

### Development Workflow
Changes auto-reload without rebuilding containers:
- Backend: Edit `/backend/src/server.js` → nodemon restarts
- Frontend: Edit `/frontend/src/App.jsx` → Vite refreshes browser

### Common Docker Commands
```bash
# View logs
docker-compose logs -f

# Access container shell
docker-compose exec backend sh
docker-compose exec mongodb mongosh zipChunker

# Rebuild containers
docker-compose up -d --build

# Full reset
docker-compose down -v
docker-compose up -d --build
```

### Troubleshooting
- **Port conflict**: Stop services with `docker-compose down`, then restart
- **MongoDB timeout**: MongoDB needs ~10 seconds to start, check `docker-compose logs mongodb`
- **Container won't start**: Run `docker-compose logs backend` to see errors, then `docker-compose up -d --build`



## API Endpoints

### Initialize Upload
```http
POST /upload/init
Content-Type: application/json

{
  "filename": "archive.zip",
  "total_size": 1073741824,
  "total_chunks": 205,
  "fingerprint": "abc123..."
}

Response:
{
  "uploadId": "507f1f77bcf86cd799439011",
  "resuming": false,
  "successfulChunks": []
}
```

### Upload Chunk
```http
POST /upload/chunk
Content-Type: multipart/form-data

uploadId: "507f1f77bcf86cd799439011"
chunkIndex: 0
file: [binary data]

Response:
{
  "message": "Chunk received successfully",
  "chunkIndex": 0
}
```

### Finalize Upload
```http
POST /upload/finalize
Content-Type: application/json

{
  "uploadId": "507f1f77bcf86cd799439011"
}

Response:
{
  "uploadId": "507f1f77bcf86cd799439011",
  "finalHash": "sha256hash...",
  "zipContents": ["file1.txt", "folder/"],
  "totalSize": 1073741824,
  "totalChunks": 205
}
```

### Check Upload Status
```http
GET /upload/status?uploadId=507f1f77bcf86cd799439011

Response:
{
  "uploadId": "507f1f77bcf86cd799439011",
  "filename": "archive.zip",
  "status": "UPLOADING",
  "totalSize": 1073741824,
  "totalChunks": 205,
  "progress": {
    "received": 150,
    "pending": 55,
    "failed": 0,
    "total": 205,
    "percentage": 73
  },
  "successfulChunks": [0, 1, 2, 3, ...]
}
```

## Configuration

**Backend (.env)**
```env
PORT=5000
MONGO_URL=mongodb://localhost:27017
UPLOADS_DIR=./uploads
CHUNK_SIZE=5242880
CLEANUP_THRESHOLD_HOURS=24
CLEANUP_INTERVAL_MS=1800000
```

## File Integrity & Hashing

SHA-256 hash calculated when all chunks uploaded, uses streaming approach for large files (>1GB). Stored in database for verification. Endpoint: `GET /upload/status?uploadId=xxx` returns `finalHash`.

```javascript
async function hashFileStream(filePath) {
  const hash = crypto.createHash('sha256');
  const stream = fs.createReadStream(filePath);
  stream.on('data', chunk => hash.update(chunk));
  stream.on('end', () => resolve(hash.digest('hex')));
}
```

## Pause & Resume Logic

**File Fingerprint**: `hash(filename + filesize)` uniquely identifies each upload.

1. Start Upload → POST `/init` with fingerprint
2. Page Refresh → Frontend loads state from localStorage
3. Click Resume → GET `/status` retrieves successful chunks
4. Continue Upload → Reconstructs chunk states, uploads remaining chunks

```javascript
const handleResumeUpload = async (resumeUploadId) => {
  const status = await uploadService.getUploadStatus(resumeUploadId);
  const states = {};
  for (let i = 0; i < status.total_chunks; i++) {
    states[i] = status.successful_chunks?.includes(i) 
      ? CHUNK_STATES.SUCCESS : CHUNK_STATES.PENDING;
  }
  setChunkStates(states);
};
```

## Crash Recovery & Cleanup

**On Startup**: Scans for incomplete uploads (status = UPLOADING), validates temp files exist, checks file size against total_size, marks incomplete uploads as recoverable.

**Automatic Cleanup**: Runs every 30 minutes, removes uploads inactive 24+ hours, detects and removes orphaned files, logs freed disk space. Configuration via `CLEANUP_THRESHOLD_HOURS` and `CLEANUP_INTERVAL_MS`.

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Upload stuck at 0% | Check backend: `curl http://localhost:5000/health` \| Verify MongoDB: `docker-compose logs mongodb` |
| Memory growing | Check cleanup: `docker-compose logs backend \| grep cleanup` |
| File corruption | Verify SHA-256: `GET /upload/status?uploadId=xxx` → compare `finalHash` |
| Port conflicts | Stop services: `docker-compose down`, then restart |
| MongoDB timeout | MongoDB needs ~10 seconds to start, check `docker-compose logs mongodb` |

## Future Enhancements

### 1. Multi-Part Upload to Cloud Storage (S3/Azure Blob)
**Current**: Files stored on local disk, limiting scalability
**Enhancement**: Direct streaming to AWS S3/Azure using native multi-part upload APIs
- **Benefits**: Unlimited storage capacity, built-in redundancy, CDN integration

### 2. WebSocket-Based Real-Time Progress
**Current**: Frontend polls `/upload/status` endpoint for progress updates
**Enhancement**: Bidirectional WebSocket connection for instant chunk acknowledgments
- **Benefits**: Eliminates polling overhead, sub-second progress updates, server-push error notifications

### 3. Client-Side Chunk-Level Hash Verification
**Current**: Only full-file SHA-256 hash calculated after finalization
**Enhancement**: Calculate and verify hash for each chunk before/after upload
- **Benefits**: Detect corruption mid-upload, retry only corrupted chunks, cryptographic proof of chunk integrity
