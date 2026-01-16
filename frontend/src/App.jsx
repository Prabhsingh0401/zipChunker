import { useState, useEffect, useRef } from 'react';
import { Cloud, Server, FileArchive } from 'lucide-react';
import {
  FileSelector,
  ProgressBar,
  ChunkGrid,
  UploadSummary,
  ErrorAlert,
  SuccessMessage,
  LiveMetrics,
} from './components/UIComponents';
import { uploadStorage } from './utils/fileUtils';
import * as uploadService from './services/uploadService';
import { generateChunks, calculateFingerprint, getChunkData } from './utils/fileUtils';

const CHUNK_STATES = {
  PENDING: 'PENDING',
  UPLOADING: 'UPLOADING',
  SUCCESS: 'SUCCESS',
  FAILED: 'FAILED',
};

export default function App() {
  const [file, setFile] = useState(null);
  const [uploadId, setUploadId] = useState(null);
  const [chunkStates, setChunkStates] = useState({});
  const [error, setError] = useState(null);
  const [successResult, setSuccessResult] = useState(null);
  const [isServerOnline, setIsServerOnline] = useState(false);
  const [showResumeOptions, setShowResumeOptions] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStartTime, setUploadStartTime] = useState(null);
  const [totalBytesUploaded, setTotalBytesUploaded] = useState(0);

  const uploadingRef = useRef(false);
  const chunksRef = useRef(null);
  const fileRef = useRef(null);

  // Check server connectivity on mount
  useEffect(() => {
    checkServerConnection();
    const interval = setInterval(checkServerConnection, 5000);
    return () => clearInterval(interval);
  }, []);

  const checkServerConnection = async () => {
    const isOnline = await uploadService.healthCheck();
    setIsServerOnline(isOnline);
  };

  // Check for incomplete uploads on mount
  useEffect(() => {
    const incompleteUploads = uploadStorage.getAllUploads();
    if (incompleteUploads.length > 0) {
      setShowResumeOptions(true);
    }
  }, []);

  // Main upload orchestrator
  useEffect(() => {
    if (!uploadId || !file || uploadingRef.current) {
      return;
    }

    uploadingRef.current = true;
    startUploadProcess();
  }, [uploadId, file]);

  const startUploadProcess = async () => {
    const currentFile = file || fileRef.current;
    if (!currentFile || !uploadId || !chunksRef.current) {
      return;
    }

    try {
      setIsUploading(true);
      setUploadStartTime(Date.now());
      setTotalBytesUploaded(0);
      const chunks = chunksRef.current;
      const pendingChunks = chunks.filter((_, idx) => chunkStates[idx] !== CHUNK_STATES.SUCCESS);

      // Upload chunks with max 3 concurrent
      const maxConcurrent = 3;
      for (let i = 0; i < pendingChunks.length; i += maxConcurrent) {
        const batch = pendingChunks.slice(i, i + maxConcurrent);
        
        // Upload batch concurrently
        await Promise.all(
          batch.map((chunk) => uploadSingleChunk(chunk))
        );
      }

      // All chunks done, finalize
      const result = await uploadService.finalizeUpload(uploadId);
      setSuccessResult(result);
      uploadStorage.removeUploadState(uploadId);
      setFile(null);
      setUploadId(null);
      setUploadStartTime(null);
      setTotalBytesUploaded(0);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsUploading(false);
      uploadingRef.current = false;
      setUploadStartTime(null);
    }
  };

  const uploadSingleChunk = async (chunk, retryCount = 0) => {
    const MAX_RETRIES = 3;

    try {
      // Mark as uploading
      setChunkStates((prev) => ({
        ...prev,
        [chunk.index]: CHUNK_STATES.UPLOADING,
      }));

      // Get chunk data (use fileRef as fallback for resume flow)
      const currentFile = file || fileRef.current;
      const chunkData = getChunkData(currentFile, chunk);

      // Upload to backend
      await uploadService.uploadChunk(uploadId, chunk.index, chunkData);

      // Mark as success
      setChunkStates((prev) => ({
        ...prev,
        [chunk.index]: CHUNK_STATES.SUCCESS,
      }));

      // Track uploaded bytes
      setTotalBytesUploaded((prev) => prev + chunk.size);

    } catch (err) {
      if (retryCount < MAX_RETRIES) {
        // Retry with exponential backoff
        const delay = Math.pow(2, retryCount) * 1000;
        await new Promise((resolve) => setTimeout(resolve, delay));
        return uploadSingleChunk(chunk, retryCount + 1);
      } else {
        // Mark as failed
        setChunkStates((prev) => ({
          ...prev,
          [chunk.index]: CHUNK_STATES.FAILED,
        }));
        throw new Error(`Failed to upload chunk ${chunk.index} after ${MAX_RETRIES} retries`);
      }
    }
  };

  // Handle file selection and initialize upload
  const handleFileSelect = async (selectedFile) => {
    if (!selectedFile) return;

    setFile(selectedFile);
    fileRef.current = selectedFile;  // Store ref immediately for startUploadProcess
    setError(null);  // Clear the resume prompt message
    setSuccessResult(null);
    uploadingRef.current = false;

    try {
      // Generate chunks
      const chunks = generateChunks(selectedFile);
      chunksRef.current = chunks;

      // If resuming, skip initialization and start upload immediately
      if (uploadId) {
        // Upload ID and chunk states already set by handleResumeUpload
        // Directly start the upload process
        uploadingRef.current = true;
        await startUploadProcess();
        return;
      }

      // Create initial chunk states
      const initialStates = {};
      chunks.forEach((chunk) => {
        initialStates[chunk.index] = CHUNK_STATES.PENDING;
      });
      setChunkStates(initialStates);

      // Initialize with backend
      const fingerprint = calculateFingerprint(selectedFile.name, selectedFile.size);

      const response = await uploadService.initUpload(
        selectedFile.name,
        selectedFile.size,
        chunks.length,
        fingerprint
      );
      
      setUploadId(response.uploadId);
      uploadStorage.saveUploadState(response.uploadId, selectedFile.name, chunks.length, fingerprint);
    } catch (err) {
      setError(`Failed to initialize upload: ${err.message}`);
      setFile(null);
    }
  };

  const handleResumeUpload = async (resumeUploadId) => {
    try {
      setError(null);
      
      // Fetch upload status
      const status = await uploadService.getUploadStatus(resumeUploadId);

      // Set the upload ID
      setUploadId(resumeUploadId);
      
      // Initialize chunk states based on backend status
      const states = {};
      for (let i = 0; i < status.total_chunks; i++) {
        states[i] = status.successful_chunks?.includes(i) ? CHUNK_STATES.SUCCESS : CHUNK_STATES.PENDING;
      }
      setChunkStates(states);

      // Create chunks array
      const chunkSize = 5 * 1024 * 1024; // 5MB
      const chunks = [];
      for (let i = 0; i < status.total_chunks; i++) {
        const start = i * chunkSize;
        const end = Math.min(start + chunkSize, status.total_size);
        chunks.push({
          index: i,
          start,
          end,
          size: end - start,
        });
      }
      chunksRef.current = chunks;

      setShowResumeOptions(false);
      
      // Prompt user to select the same file
      setError(`Select the file "${status.filename}" to resume upload`);
    } catch (err) {
      setError(`Failed to resume upload: ${err.message}`);
    }
  };

  const handleClearAllIncomplete = () => {
    uploadStorage.getAllUploads().forEach((upload) => {
      uploadStorage.removeUploadState(upload.uploadId);
    });
    setShowResumeOptions(false);
  };

  const handleCancelUpload = () => {
    uploadingRef.current = true; // Prevent further uploads
    setFile(null);
    setUploadId(null);
    setChunkStates({});
    setIsUploading(false);
  };

  const currentChunks = Object.values(chunkStates).filter((s) => s === CHUNK_STATES.SUCCESS).length;
  const totalChunks = Object.keys(chunkStates).length;

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-4xl mx-auto px-6 py-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <Cloud size={28} className="text-slate-900" />
              <h1 className="text-2xl font-bold text-slate-900">File Uploader</h1>
            </div>
            <div className="flex items-center gap-2">
              <Server size={16} className={isServerOnline ? 'text-green-600' : 'text-slate-400'} />
              <span className={`text-sm font-medium ${isServerOnline ? 'text-green-600' : 'text-slate-500'}`}>
                {isServerOnline ? 'Connected' : 'Offline'}
              </span>
            </div>
          </div>
          <p className="text-sm text-slate-600">Upload large files with automatic chunking and resumable capability</p>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto w-full px-6 py-8">
        {/* Resume Options */}
        {showResumeOptions && (
          <section className="bg-slate-50 border border-slate-200 rounded-lg p-5 mb-6">
            <h2 className="text-base font-semibold text-slate-900 mb-4">Incomplete Uploads</h2>
            <div className="space-y-3 mb-4">
              {uploadStorage.getAllUploads().map((upload) => (
                <div key={upload.uploadId} className="flex items-center justify-between p-4 bg-white rounded-lg border border-slate-200 hover:border-slate-300 transition-colors">
                  <div className="flex items-center gap-3 flex-1">
                    <FileArchive size={18} className="text-slate-400 flex-shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">{upload.filename}</p>
                      <p className="text-xs text-slate-500">{upload.uploadId.substring(0, 12)}...</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleResumeUpload(upload.uploadId)}
                    className="px-3 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex-shrink-0"
                  >
                    Resume
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={handleClearAllIncomplete}
              className="w-full px-4 py-2 text-sm font-medium text-slate-700 bg-slate-200 hover:bg-slate-300 rounded-lg transition-colors"
            >
              Clear All
            </button>
          </section>
        )}

        {/* Error Alert */}
        {error && (
          <ErrorAlert error={error} onDismiss={() => setError(null)} />
        )}

        {/* Success Message */}
        {successResult && <SuccessMessage result={successResult} />}

        {/* File Selector */}
        {!successResult && (
          <>
            <section className="bg-white rounded-lg border border-slate-200 p-6 mb-6">
              <FileSelector onFileSelect={handleFileSelect} disabled={!isServerOnline} />
            </section>

            {/* Upload Summary */}
            {file && <UploadSummary file={file} uploadId={uploadId} />}

            {/* Upload Progress */}
            {isUploading && totalChunks > 0 && (
              <section className="bg-white border border-slate-200 rounded-lg p-6 mb-6">
                <h3 className="text-base font-semibold text-slate-900 mb-4">Upload Progress</h3>
                <ProgressBar current={currentChunks} total={totalChunks} />
                <LiveMetrics 
                  uploadStartTime={uploadStartTime} 
                  totalBytesUploaded={totalBytesUploaded}
                  totalBytes={file?.size || 0}
                  isUploading={isUploading}
                />
                <ChunkGrid chunkStates={chunkStates} />
              </section>
            )}
          </>
        )}

        {/* Action Buttons */}
        {!successResult && file && (
          <div className="flex gap-3 mb-6">
            <button onClick={handleCancelUpload} className="flex-1 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors">
              Cancel
            </button>
          </div>
        )}

        {successResult && (
          <div className="flex gap-3 mb-6">
            <button onClick={() => setSuccessResult(null)} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors">
              Upload Another File
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

