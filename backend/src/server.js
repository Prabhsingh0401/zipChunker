require('dotenv').config();
const express = require('express');
const cors = require('cors');
const database = require('./models/database');
const uploadRoutes = require('./routes/uploadRoutes');
const { errorHandler, requestLogger } = require('./middleware/errorHandler');
const recovery = require('./services/recoveryService');

const app = express();
const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Middleware
app.use(cors({
  origin: [
    FRONTEND_URL,
    'http://localhost:5173',
    'http://frontend:5173'
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(requestLogger);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// API Routes
app.use('/upload', uploadRoutes);

// Error handling middleware (must be last)
app.use(errorHandler);

// Initialize and start server
async function startServer() {
  try {
    // Connect to database
    console.log('Connecting to MongoDB...');
    await database.connect();
    console.log('MongoDB connected');

    // Perform crash recovery
    console.log('Performing crash recovery...');
    await recovery.performCrashRecovery();

    // Start cleanup scheduler
    recovery.startCleanupScheduler();

    // Start listening
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log('Available endpoints:');
      console.log('  POST   /upload/init');
      console.log('  POST   /upload/chunk');
      console.log('  POST   /upload/finalize');
      console.log('  GET    /upload/status');
      console.log('  GET    /health');
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  recovery.stopCleanupScheduler();
  await database.disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully...');
  recovery.stopCleanupScheduler();
  await database.disconnect();
  process.exit(0);
});

startServer();
