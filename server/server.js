import http from 'node:http';
import { Server } from 'socket.io';
import app from './src/app.js';
import { connectDB, disconnectDB } from './src/config/db.js';
import { corsOptions, env, validateRequiredEnv } from './src/config/env.js';
import { registerCallSocketHandler } from './src/sockets/callSocketHandler.js';

let server;
let io;

const startServer = async () => {
  try {
    validateRequiredEnv();
    await connectDB();

    server = http.createServer(app);
    io = new Server(server, {
      cors: corsOptions,
    });
    registerCallSocketHandler(io);

    server.listen(env.port, () => {
      console.log(
        `Server listening on port ${env.port} in ${env.nodeEnv} mode`
      );
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
};

const shutdown = async (signal) => {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  try {
    if (io) {
      await new Promise((resolve) => io.close(() => resolve()));
    } else if (server) {
      await new Promise((resolve) => server.close(() => resolve()));
    }
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error('Error during shutdown:', err);
    process.exit(1);
  }
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
  shutdown('unhandledRejection');
});

startServer();
