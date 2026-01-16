import React from 'react';
import { Upload, CheckCircle2, AlertCircle, ChevronRight, Loader2 } from 'lucide-react';

/**
 * File selector component
 */
export function FileSelector({ onFileSelect, disabled }) {
  const handleFileChange = (e) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      onFileSelect(selectedFile);
    }
  };

  return (
    <div>
      <label htmlFor="file-input" className="block cursor-pointer">
        <div className={`flex flex-col items-center justify-center w-full px-6 py-16 border-2 border-dashed rounded-xl transition-all duration-200 ${disabled ? 'border-slate-200 bg-slate-50' : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50'}`} style={{opacity: disabled ? 0.6 : 1, cursor: disabled ? 'not-allowed' : 'pointer'}}>
          <div className={`text-center ${disabled ? 'text-slate-400' : 'text-slate-600'}`}>
            <div className="mb-3 flex justify-center">
              <Upload size={40} className={disabled ? 'text-slate-400' : 'text-slate-500'} />
            </div>
            <h3 className="text-lg font-semibold text-slate-900 mb-1">Select ZIP File</h3>
            <p className="text-sm text-slate-500">Drag and drop or click to browse</p>
          </div>
        </div>
      </label>
      <input
        id="file-input"
        type="file"
        accept=".zip"
        onChange={handleFileChange}
        disabled={disabled}
        className="hidden"
      />
    </div>
  );
}

/**
 * Progress bar component
 */
export function ProgressBar({ current, total }) {
  const percentage = total > 0 ? Math.round((current / total) * 100) : 0;

  return (
    <div className="mb-6">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-slate-600">Progress</span>
        <span className="text-sm font-semibold text-slate-900">{percentage}%</span>
      </div>
      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
        <div 
          className="h-full bg-slate-900 rounded-full transition-all duration-300" 
          style={{ width: `${percentage}%` }} 
        />
      </div>
      <p className="text-xs text-slate-500 mt-2">
        {current}/{total} chunks uploaded
      </p>
    </div>
  );
}

/**
 * Chunk status grid
 */
export function ChunkGrid({ chunkStates }) {
  const chunks = Object.entries(chunkStates);

  return (
    <div className="my-6">
      <h4 className="text-sm font-semibold text-slate-600 mb-3">Chunk Status</h4>
      <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
        {chunks.map(([index, state]) => {
          const stateConfig = {
            'PENDING': { bg: 'bg-slate-100', text: 'text-slate-600', label: '○' },
            'UPLOADING': { bg: 'bg-blue-100', text: 'text-blue-600', label: '↻' },
            'SUCCESS': { bg: 'bg-green-100', text: 'text-green-600', label: '✓' },
            'FAILED': { bg: 'bg-red-100', text: 'text-red-600', label: '✕' },
          };
          
          const config = stateConfig[state.toUpperCase()] || stateConfig['PENDING'];
          
          return (
            <div
              key={index}
              className={`p-2 rounded text-center text-xs font-medium transition-colors ${config.bg} ${config.text}`}
              title={`Chunk ${index}: ${state}`}
            >
              {config.label}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Metrics display component
 */
export function MetricsDisplay({ metrics, totalSize }) {
  if (!metrics) {
    return null;
  }

  return (
    <div className="grid grid-cols-2 gap-4 mt-6 pt-6 border-t border-slate-200">
      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">Speed</p>
        <p className="text-xl font-semibold text-slate-900">{metrics.speedMBps} MB/s</p>
      </div>
      <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1">ETA</p>
        <p className="text-xl font-semibold text-slate-900">{formatTime(metrics.eta)}</p>
      </div>
    </div>
  );
}

/**
 * Upload summary component
 */
export function UploadSummary({ file, uploadId }) {
  if (!file) return null;

  return (
    <div className="border border-slate-200 rounded-lg p-5 mb-6 bg-white">
      <h3 className="text-base font-semibold text-slate-900 mb-4">File Details</h3>
      <div className="space-y-3 text-sm">
        <div className="flex justify-between items-center">
          <span className="text-slate-600">File</span>
          <span className="font-medium text-slate-900 text-right break-all">{file.name}</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-slate-600">Size</span>
          <span className="font-medium text-slate-900">{formatBytes(file.size)}</span>
        </div>
        {uploadId && (
          <div className="flex justify-between items-start">
            <span className="text-slate-600">ID</span>
            <code className="text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded font-mono text-right">{uploadId.substring(0, 12)}...</code>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Error alert component
 */
export function ErrorAlert({ error, onDismiss }) {
  if (!error) return null;

  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6 flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertCircle size={20} className="text-red-600 flex-shrink-0 mt-0.5" />
        <p className="text-red-800 text-sm">{error}</p>
      </div>
      <button 
        onClick={onDismiss} 
        className="text-red-500 hover:text-red-700 font-semibold text-lg flex-shrink-0"
      >
        ×
      </button>
    </div>
  );
}

/**
 * Success message component
 */
export function SuccessMessage({ result }) {
  if (!result) return null;

  return (
    <div className="bg-green-50 border border-green-200 rounded-lg p-6 mb-6">
      <div className="flex items-start gap-3 mb-4">
        <CheckCircle2 size={24} className="text-green-600 flex-shrink-0 mt-0.5" />
        <h3 className="text-lg font-semibold text-green-900">Upload Completed</h3>
      </div>
      <div className="space-y-4">
        <div>
          <p className="text-xs font-medium text-slate-600 uppercase tracking-wide mb-2">File Hash</p>
          <code className="block w-full bg-slate-100 text-slate-700 p-3 rounded font-mono text-xs overflow-x-auto break-all">{result.finalHash}</code>
        </div>
        {result.zipContents && result.zipContents.length > 0 && (
          <div>
            <p className="text-xs font-medium text-slate-600 uppercase tracking-wide mb-2">Contents ({result.zipContents.length} files)</p>
            <div className="bg-white rounded border border-slate-200 p-3 max-h-48 overflow-y-auto">
              <ul className="space-y-1 text-sm text-slate-700">
                {result.zipContents.slice(0, 10).map((item, i) => (
                  <li key={i} className="flex items-start gap-2 truncate">
                    <span className="text-slate-400 flex-shrink-0">•</span>
                    <span className="truncate text-xs">{item}</span>
                  </li>
                ))}
                {result.zipContents.length > 10 && (
                  <li className="text-slate-500 text-xs">+ {result.zipContents.length - 10} more files</li>
                )}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Live metrics component showing speed and ETA
 */
export function LiveMetrics({ uploadStartTime, totalBytesUploaded, totalBytes, isUploading }) {
  const [metrics, setMetrics] = React.useState({ speed: 0, eta: 0 });

  React.useEffect(() => {
    if (!isUploading || !uploadStartTime) return;

    const updateMetrics = () => {
      const elapsedSeconds = (Date.now() - uploadStartTime) / 1000;
      const speedMBps = totalBytesUploaded / (1024 * 1024) / elapsedSeconds;
      const remainingBytes = totalBytes - totalBytesUploaded;
      const etaSeconds = speedMBps > 0 ? remainingBytes / (1024 * 1024) / speedMBps : 0;

      setMetrics({ speed: speedMBps, eta: etaSeconds });
    };

    const interval = setInterval(updateMetrics, 1000);
    updateMetrics();
    return () => clearInterval(interval);
  }, [isUploading, uploadStartTime, totalBytesUploaded, totalBytes]);

  return (
    <div className="grid grid-cols-2 gap-4 mt-4">
      <div className="bg-slate-50 rounded-lg p-4">
        <p className="text-xs text-slate-500 font-medium mb-1">Upload Speed</p>
        <p className="text-lg font-semibold text-slate-900">{metrics.speed.toFixed(2)} MB/s</p>
      </div>
      <div className="bg-slate-50 rounded-lg p-4">
        <p className="text-xs text-slate-500 font-medium mb-1">Time Remaining</p>
        <p className="text-lg font-semibold text-slate-900">{formatTime(metrics.eta)}</p>
      </div>
    </div>
  );
}

/**
 * Helper function to format bytes
 */
function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

/**
 * Helper function to format time
 */
function formatTime(seconds) {
  if (seconds === 0 || !isFinite(seconds)) return '--';
  if (seconds < 60) return Math.round(seconds) + 's';
  if (seconds < 3600) return Math.round(seconds / 60) + 'm';
  return Math.round(seconds / 3600) + 'h';
}
