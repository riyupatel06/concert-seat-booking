require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const connectDB = require('./config/db');
const app = require('./app');
const { seedDatabase } = require('./services/seedService');
const { releaseExpiredHolds } = require('./services/seatService');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    methods: ['GET', 'POST'],
  },
});

app.set('io', io);

io.on('connection', (socket) => {
  socket.on('joinConcert', (concertId) => {
    if (concertId) {
      socket.join(`concert:${concertId}`);
    }
  });

  socket.on('leaveConcert', (concertId) => {
    if (concertId) {
      socket.leave(`concert:${concertId}`);
    }
  });
});

const startServer = async () => {
  await connectDB();
  await seedDatabase();

  // Periodic background cleanup every 10 seconds to release expired holds
  const CLEANUP_INTERVAL_MS = 10 * 1000;
  setInterval(async () => {
    try {
      const released = await releaseExpiredHolds(io);
      if (released > 0) {
        console.log(`Background cleanup: released ${released} expired held seat(s).`);
      }
    } catch (err) {
      console.error('Background hold cleanup error:', err.message);
    }
  }, CLEANUP_INTERVAL_MS);

  server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
};

startServer();
