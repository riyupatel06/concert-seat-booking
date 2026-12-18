# Concert Seat Booking System (MERN Stack)

A full-stack **Concert Seat Booking System** built with **MongoDB, Express.js, React.js (Vite), Node.js, and Socket.IO**. It demonstrates atomic seat locking, automatic 5-minute hold expiration, race-condition prevention, idempotent simulated payments, and real-time seat map updates.

---

## Features

- **Browse Concerts:** View upcoming concerts with venue, date, ticket price, and live available seat count.
- **Interactive 10×10 Seat Map (100 Seats):** Visual seat layout (`A1`–`J10`) with color-coded status:
  - **Green:** Available
  - **Yellow:** Temporarily Held (5-minute lock)
  - **Red:** Sold
  - **Blue:** Selected by current user
- **Atomic Seat Locking:** Prevents double-booking even when multiple users click the same seat at the exact same moment. Multi-seat holds are all-or-nothing (with automatic rollback if any seat is unavailable).
- **Automatic 5-Minute Hold Expiry:**
  - Checked on-demand before seat reads, holds, booking creation, and payments.
  - Background cleanup job runs every 10 seconds to release expired holds and mark pending bookings as `EXPIRED`.
- **Live Countdown Timer:** Displays remaining hold time (`MM:SS`) in the UI.
- **Safe Simulated Payment:** Supports `Pay Now` (confirms booking and marks seats `SOLD`) and `Cancel Payment` (cancels booking and immediately releases seats back to `AVAILABLE`), protected against duplicate payment requests.
- **Real-Time Updates (Socket.IO):** Broadcasts seat status changes (`HELD`, `SOLD`, `AVAILABLE`) instantly to all users viewing the same concert.
- **JWT Authentication:** Simple registration, login, and protected booking/payment routes (includes a 1-click Demo User on the login page).

---

## Technology Stack

- **Frontend:** React.js (Vite), React Router, Axios, Socket.IO Client, CSS
- **Backend:** Node.js, Express.js, Mongoose, Socket.IO, JSON Web Tokens (JWT), bcryptjs
- **Database:** MongoDB (MongoDB Atlas)
- **Testing:** Jest, Supertest

---

## Folder Structure

```text
concert-seat-booking/
├── frontend/
│   ├── src/
│   │   ├── components/       # Navbar, ProtectedRoute, CountdownTimer
│   │   ├── context/          # AuthContext (JWT + user state)
│   │   ├── pages/            # Home, ConcertDetails, SeatSelection, BookingConfirmation, Payment, MyBookings, Login, Register
│   │   ├── services/         # Axios API client
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── backend/
│   ├── config/               # db.js (MongoDB connection)
│   ├── controllers/          # auth, concert, seat, booking, payment controllers
│   ├── middleware/           # authMiddleware (JWT), errorMiddleware
│   ├── models/               # User, Concert, Seat, Booking, Payment
│   ├── routes/               # Express route definitions
│   ├── services/             # seatService (atomic locking & expiry), seedService
│   ├── tests/                # Jest + Supertest concurrency & booking tests
│   ├── .env.example
│   ├── app.js
│   ├── server.js
│   └── package.json
└── README.md
```

---

## Installation & Setup

### 1. Prerequisites
- Node.js (v18+ recommended)
- MongoDB Atlas connection string (or local MongoDB)

### 2. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```
Update `backend/.env` with your MongoDB URI and JWT secret:
```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.oruyq17.mongodb.net/concert-seat-booking?retryWrites=true&w=majority
JWT_SECRET=your_jwt_secret_here
CLIENT_URL=http://localhost:5173
HOLD_DURATION_MINUTES=5
```

### 3. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env
```
`frontend/.env`:
```env
VITE_API_URL=http://localhost:5000
```

---

## Running the Application

### Start Backend
```bash
cd backend
npm start
```
On first startup, the backend automatically seeds **3 sample concerts** with **100 seats each (`A1`–`J10`)** and a demo user (`demo@concert.com` / `password123`).

### Start Frontend
```bash
cd frontend
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## API Endpoints

### Authentication
- `POST /api/auth/register` — Register a new user
- `POST /api/auth/login` — Login and receive JWT token

### Concerts
- `GET /api/concerts` — List all concerts with available seat counts
- `GET /api/concerts/:id` — Get single concert details

### Seats
- `GET /api/seats/:concertId` — Get all 100 seats for a concert (auto-releases expired holds first)
- `POST /api/seats/hold` — *(Auth)* Atomically hold selected seats for 5 minutes
- `POST /api/seats/release` — *(Auth)* Release user's own held seats

### Bookings
- `POST /api/bookings/create` — *(Auth)* Create a `PENDING` booking from active held seats
- `GET /api/bookings/my-bookings` — *(Auth)* Get current user's bookings
- `GET /api/bookings/:id` — *(Auth)* Get booking details by ID

### Payments
- `POST /api/payments/process` — *(Auth)* Process simulated payment (`action: "PAY" | "CANCEL" | "FAIL"`)

---

## Database Models

- **User:** `name`, `email` (unique), `password` (bcrypt hashed)
- **Concert:** `title`, `description`, `venue`, `date`, `ticketPrice`, `totalSeats`
- **Seat:** `concertId`, `seatNumber`, `status` (`AVAILABLE | HELD | SOLD`), `heldBy`, `holdExpiresAt`, `bookingId`
  - Indexes: `{ concertId: 1, seatNumber: 1 }` (unique), `{ status: 1, holdExpiresAt: 1 }`
- **Booking:** `userId`, `concertId`, `seats`, `totalAmount`, `status` (`PENDING | CONFIRMED | CANCELLED | EXPIRED`), `holdExpiresAt`, `isProcessingPayment`
- **Payment:** `bookingId`, `userId`, `amount`, `status` (`SUCCESS | FAILED | CANCELLED`)

---

## Seat Booking & Payment Workflow

1. **Hold Seats:** User selects available seats and clicks **Hold Seats**. The backend runs an atomic conditional `Seat.updateMany({ concertId, seatNumber: { $in }, status: 'AVAILABLE' }, { $set: { status: 'HELD', heldBy, holdExpiresAt } })`. If `modifiedCount !== seatNumbers.length`, any partially held seats from that request are rolled back and `409 Conflict` is returned.
2. **Create Booking:** Backend verifies all seats are `HELD` by the requesting user and `holdExpiresAt > now`, computes `totalAmount` server-side, and creates a `PENDING` booking.
3. **Payment:** Backend atomically sets `isProcessingPayment: true` on the `PENDING` booking (preventing duplicate concurrent payments).
   - If expired -> marks booking `EXPIRED`, releases seats, returns `400`.
   - If `CANCEL`/`FAIL` -> marks booking `CANCELLED`, releases seats to `AVAILABLE`.
   - If `PAY` -> atomically updates seats from `HELD` to `SOLD`, records `Payment` (`SUCCESS`), marks booking `CONFIRMED`, and broadcasts `seatsUpdated` via Socket.IO.

---

## Testing

Run the automated backend Jest + Supertest suite (covers single-seat locking, concurrent requests, 5-minute expiry, unauthorized release rejection, payment after expiry, cancel-payment release, duplicate payment prevention, and multi-seat rollback):

```bash
cd backend
npm test
```

---

## Known Limitations

- The current demo uses **100 seats per concert** and a single Node.js + MongoDB setup, which is **not production-ready for 500,000 concurrent users**.
- Payment is simulated locally without a real payment gateway webhook.
- Socket.IO runs in-memory on a single server instance without a Redis adapter.

---

## System Design for 50,000 Seats and 500,000 Users

To handle a massive launch where **500,000 users arrive in the first 10 minutes** competing for **50,000 seats**, we would evolve the architecture with the following infrastructure:

1. **Load Balancing and Multiple Backend Servers:** Place an L7 Load Balancer (e.g., AWS ALB / NGINX) in front of a horizontally scaled cluster of stateless Node.js API servers (auto-scaling across multiple availability zones) behind a CDN for static React assets.
2. **Redis for Distributed Seat Locking and Caching:** Move hot seat-availability reads and short-lived 5-minute seat holds into **Redis**. Use atomic Lua scripts or `SET key value NX EX 300` (Redlock pattern) so 500,000 concurrent lock attempts resolve in sub-millisecond memory operations instead of hitting MongoDB directly.
3. **MongoDB Indexes, Sharding, and Atomic Updates:** Keep MongoDB as the durable source of truth for confirmed bookings and payments. Shard `Seat` and `Booking` collections by `concertId`, maintain compound unique indexes `{ concertId: 1, seatNumber: 1 }`, and use conditional atomic updates / multi-document transactions when finalizing `HELD -> SOLD`.
4. **Queue-Based Handling of High Traffic (Virtual Waiting Room + Message Queue):** Put a **virtual waiting room / token-bucket rate limiter** at the edge so only a manageable wave enters the seat-selection page at once, and use **Kafka / RabbitMQ / BullMQ** to decouple heavy post-booking tasks (ticket PDF generation, emails, analytics) from the critical checkout path.
5. **Scalable Real-Time Updates:** Use **Socket.IO with the Redis Pub/Sub Adapter** across all Node.js instances, and batch/throttle seat-map broadcasts (e.g., every 500ms per concert or per stadium section) instead of broadcasting 50,000-seat payloads on every single click.
6. **Payment Idempotency and Reliable Booking Confirmation:** Require a client-generated `idempotencyKey` on every payment request stored in Redis/MongoDB, verify payment gateway webhooks with cryptographic signatures, and run a reconciliation worker to ensure a user is never charged for an expired hold and no seat is ever sold twice.
