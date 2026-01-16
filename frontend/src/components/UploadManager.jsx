import React, { useEffect, useRef } from 'react';
import * as uploadService from '../services/uploadService';
import { generateChunks, getChunkData, calculateFingerprint, uploadStorage } from '../utils/fileUtils';
import { useUpload, useChunkQueue } from '../hooks/useUpload';

const CHUNK_STATES = {
  PENDING: 'PENDING',
  UPLOADING: 'UPLOADING',
  SUCCESS: 'SUCCESS',
  ERROR: 'ERROR',
};

/**
 * Upload manager component - handles all upload logic
 */
export function UploadManager({ file, onUploadStart, onProgress, onSuccess, onError }) {
  const {
    uploadId,
    chunkStates,
    initializeUpload,
    updateChunkState,
    recordChunkUpload,
    finalize,
  } = useUpload();

  const { queue, activeCount, enqueueChunk, processQueue, clearQueue } = useChunkQueue(3);
  const chunksRef = useRef(null);
  const processingRef = useRef(false);

  // Initialize upload when file is selected
  useEffect(() => {
    if (!file) return;

    const initUpload = async () => {
      try {
        onUploadStart?.();

        // Generate chunks
        const chunks = generateChunks(file);
        chunksRef.current = chunks;

        // Calculate fingerprint for resumption
        const fingerprint = calculateFingerprint(file.name, file.size);

        // Initialize with backend
        const id = await initializeUpload(
          file.name,
          file.size,
          chunks.length,
          fingerprint
        );

        // Save state for resumption
        uploadStorage.saveUploadState(id, file.name, chunks.length, fingerprint);

        // Enqueue pending chunks
        for (const chunk of chunks) {
          const state = chunkStates[chunk.index];
          if (state !== CHUNK_STATES.SUCCESS) {
            enqueueChunk({
              id: `${id}-${chunk.index}`,
              uploadId: id,
              chunkIndex: chunk.index,
              chunkInfo: chunk,
              onError: (error) => {
                console.error(`Chunk ${chunk.index} error:`, error);
                updateChunkState(chunk.index, CHUNK_STATES.ERROR);
              },
            });
          }
        }
      } catch (err) {
        onError?.(err.message);
      }
    };

    initUpload();
  }, [file, initializeUpload, updateChunkState, enqueueChunk, onUploadStart, onError, chunkStates]);

  // Process upload queue
  useEffect(() => {
    if (!uploadId || processingRef.current || queue.length === 0) {
      return;
    }

    processingRef.current = true;

    const uploadChunk = async (chunkItem) => {
      try {
        updateChunkState(chunkItem.chunkIndex, CHUNK_STATES.UPLOADING);

        const chunkData = getChunkData(file, chunkItem.chunkInfo);
        await uploadService.uploadChunk(chunkItem.uploadId, chunkItem.chunkIndex, chunkData);

        updateChunkState(chunkItem.chunkIndex, CHUNK_STATES.SUCCESS);
        recordChunkUpload(chunkItem.chunkInfo.size, file.size);

        // Report progress
        const successCount = Object.values(chunkStates).filter(
          (state) => state === CHUNK_STATES.SUCCESS
        ).length;
        onProgress?.(successCount, chunksRef.current.length);

        // Check if all chunks are uploaded
        if (successCount === chunksRef.current.length) {
          await finalizeUpload();
        }
      } catch (error) {
        throw error;
      }
    };

    processQueue(uploadChunk).finally(() => {
      processingRef.current = false;
    });
  }, [uploadId, queue, file, chunkStates, updateChunkState, recordChunkUpload, onProgress, processQueue]);

  const finalizeUpload = async () => {
    try {
      const result = await finalize(uploadId);
      onSuccess?.(result);
    } catch (err) {
      onError?.(err.message);
    }
  };

  const cancelUpload = () => {
    clearQueue();
  };

  return {
    uploadId,
    chunkStates,
    activeCount,
    totalChunks: chunksRef.current?.length || 0,
    cancelUpload,
  };
}
