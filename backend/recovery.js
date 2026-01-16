const recoveryService = require('./src/services/recoveryService');

// Re-export recovery functions
module.exports = {
  performCrashRecovery: () => recoveryService.performCrashRecovery(),
  cleanupInactiveUploads: () => recoveryService.cleanupInactiveUploads(),
  startCleanupScheduler: () => recoveryService.startCleanupScheduler(),
  stopCleanupScheduler: () => recoveryService.stopCleanupScheduler(),
};
