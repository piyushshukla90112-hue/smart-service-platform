import http from 'http';
import dotenv from 'dotenv';
dotenv.config();

import app from './app.js';
import { connectDB } from './config/db.js';
import { initSocket } from './services/socketService.js';
import { startReminderCron } from './jobs/reminderCron.js';

const server = http.createServer(app);
const PORT = process.env.PORT || 5000;

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
});

// Initialize Socket.io
initSocket(server);

// Start HTTP server immediately and connect Database
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Server listening on http://localhost:${PORT}`);
  console.log(`📚 Swagger API Docs available at http://localhost:${PORT}/api/v1/docs\n`);

  connectDB()
    .then(() => {
      startReminderCron();
    })
    .catch((err) => {
      console.error('Failed to connect DB:', err.message);
      process.exit(1);
    });
});
