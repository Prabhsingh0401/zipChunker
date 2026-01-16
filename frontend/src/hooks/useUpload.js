import { useState, useCallback, useRef, useEffect } from 'react';
import * as uploadService from '../services/uploadService';
import { generateChunks, getChunkData, calculateMetrics } from '../utils/fileUtils';

const CHUNK_STATES = {
  PENDING: 'PENDING',
  UPLOADING: 'UPLOADING',
  SUCCESS: 'SUCCESS',
  ERROR: 'ERROR',
};

const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 2000, 4000]; // exponential backoff in ms

/**
 * Custom hook for chunk upload queue management
 */
export function useChunkQueue(maxConcurrent = 3) {
  const [queue, setQueue] = useState([]);
  const [activeCount, setActiveCount] = useState(0);
  const activeUploadsRef = useRef(new Set());

  const enqueueChunk = useCallback((chunk) => {
    setQueue((prev) => [...prev, { ...chunk, retries: 0 }]);
  }, []);

  const processQueue = useCallback(async (uploadFn) => {
    while (queue.length > 0 && activeCount < maxConcurrent) {
      const chunk = queue[0];

      if (activeUploadsRef.current.has(chunk.id)) {
        setQueue((prev) => prev.slice(1));
        continue;
      }

      activeUploadsRef.current.add(chunk.id);
      setActiveCount((prev) => prev + 1);

      try {
        await uploadFn(chunk);
        setQueue((prev) => prev.slice(1));
      } catch (error) {
        if (chunk.retries < MAX_RETRIES) {
          const delay = RETRY_DELAYS[chunk.retries] || 4000;
          await new Promise((resolve) => setTimeout(resolve, delay));
          chunk.retries += 1;
          setQueue((prev) => {
            const newQueue = [...prev];
            newQueue[0] = chunk;
            return newQueue;
          });
        } else {
          chunk.onError?.(error);
          setQueue((prev) => prev.slice(1));
        }
      } finally {
        activeUploadsRef.current.delete(chunk.id);
        setActiveCount((prev) => prev - 1);
      }
    }
  }, [queue, activeCount, maxConcurrent]);

  const clearQueue = useCallback(() => {
    setQueue([]);
    activeUploadsRef.current.clear();
    setActiveCount(0);
  }, []);

  return {
    queue,
    activeCount,
    enqueueChunk,
    processQueue,
    clearQueue,
  };
}

/**
 * Custom hook for managing upload state
 */
export function useUpload() {
  const [file, setFile] = useState(null);
  const [uploadId, setUploadId] = useState(null);
  const [chunkStates, setChunkStates] = useState({});
  const [isUploading, setIsUploading] = useState(false);
  const [isFinalized, setIsFinalized] = useState(false);
  const [error, setError] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const startTimeRef = useRef(null);
  const uploadedBytesRef = useRef(0);

  const selectFile = useCallback((selectedFile) => {
    setFile(selectedFile);
    setChunkStates({});
    setError(null);
    setIsFinalized(false);
  }, []);

  const initializeUpload = useCallback(async (filename, totalSize, totalChunks, fingerprint) => {
    try {
      setError(null);
      setIsUploading(true);
      startTimeRef.current = Date.now();
      uploadedBytesRef.current = 0;

      const response = await uploadService.initUpload(
        filename,
        totalSize,
        totalChunks,
        fingerprint
      );

      setUploadId(response.uploadId);

      // Initialize chunk states
      const states = {};
      for (let i = 0; i < totalChunks; i++) {
        states[i] = response.successfulChunks?.includes(i)
          ? CHUNK_STATES.SUCCESS
          : CHUNK_STATES.PENDING;
      }
      setChunkStates(states);

      // Update metrics for already uploaded chunks
      if (response.successfulChunks?.length > 0) {
        uploadedBytesRef.current = response.successfulChunks.length * 5 * 1024 * 1024;
        updateMetrics(totalSize);
      }

      return response.uploadId;
    } catch (err) {
      setError(err.message);
      setIsUploading(false);
      throw err;
    }
  }, []);

  const updateChunkState = useCallback((chunkIndex, state) => {
    setChunkStates((prev) => ({
      ...prev,
      [chunkIndex]: state,
    }));
  }, []);

  const updateMetrics = useCallback((totalSize) => {
    if (!startTimeRef.current) return;
    const metrics = calculateMetrics(totalSize, uploadedBytesRef.current, startTimeRef.current);
    setMetrics(metrics);
  }, []);

  const recordChunkUpload = useCallback((chunkSize, totalSize) => {
    uploadedBytesRef.current += chunkSize;
    updateMetrics(totalSize);
  }, [updateMetrics]);

  const finalize = useCallback(async (uploadIdToFinalize) => {
    try {
      setError(null);
      const result = await uploadService.finalizeUpload(uploadIdToFinalize);
      setIsUploading(false);
      setIsFinalized(true);
      return result;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  }, []);

  const reset = useCallback(() => {
    setFile(null);
    setUploadId(null);
    setChunkStates({});
    setIsUploading(false);
    setIsFinalized(false);
    setError(null);
    setMetrics(null);
    startTimeRef.current = null;
    uploadedBytesRef.current = 0;
  }, []);

  return {
    file,
    uploadId,
    chunkStates,
    isUploading,
    isFinalized,
    error,
    metrics,
    selectFile,
    initializeUpload,
    updateChunkState,
    recordChunkUpload,
    finalize,
    reset,
  };
}

/**
 * Custom hook for resuming uploads
 */
export function useResumeUpload() {
  const [resumedUpload, setResumedUpload] = useState(null);
  const [isResuming, setIsResuming] = useState(false);

  const resumeUpload = useCallback(async (uploadId) => {
    try {
      setIsResuming(true);
      const status = await uploadService.getUploadStatus(uploadId);
      setResumedUpload(status);
      return status;
    } catch (err) {
      console.error('Failed to resume upload:', err);
      return null;
    } finally {
      setIsResuming(false);
    }
  }, []);

  return {
    resumedUpload,
    isResuming,
    resumeUpload,
  };
}
