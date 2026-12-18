require('dotenv').config();
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/User');
const Concert = require('../models/Concert');
const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const { createSeatsForConcert } = require('../services/seedService');

let concert;
let tokenA;
let tokenB;
let userA;
let userB;

jest.setTimeout(30000);

beforeAll(async () => {
  process.env.JWT_SECRET = 'test_jwt_secret';
  const baseUri =
    process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/concert-seat-booking';
  const testUri = baseUri.replace(
    /\/concert-seat-booking(\?|$)/,
    '/concert-seat-booking-test$1'
  );
  await mongoose.connect(testUri);
}, 30000);

afterAll(async () => {
  await mongoose.disconnect();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Concert.deleteMany({}),
    Seat.deleteMany({}),
    Booking.deleteMany({}),
    Payment.deleteMany({}),
  ]);

  const resA = await request(app).post('/api/auth/register').send({
    name: 'User A',
    email: 'usera@test.com',
    password: 'password123',
  });
  tokenA = resA.body.token;
  userA = resA.body.user;

  const resB = await request(app).post('/api/auth/register').send({
    name: 'User B',
    email: 'userb@test.com',
    password: 'password123',
  });
  tokenB = resB.body.token;
  userB = resB.body.user;

  concert = await Concert.create({
    title: 'Test Concert',
    description: 'Test Description',
    venue: 'Test Arena',
    date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    ticketPrice: 1000,
    totalSeats: 100,
  });

  await createSeatsForConcert(concert._id);
});

describe('Concert Seat Booking - Locking, Expiry, Concurrency & Payment', () => {
  test('1 & 2. User A holds A1, User B tries to hold A1 while active and fails', async () => {
    const holdResA = await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['A1'] });

    expect(holdResA.status).toBe(200);
    expect(holdResA.body.seats[0].status).toBe('HELD');
    expect(holdResA.body.seats[0].heldBy).toBe(userA._id);

    const holdResB = await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ concertId: concert._id, seatNumbers: ['A1'] });

    expect(holdResB.status).toBe(409);
    expect(holdResB.body.message).toMatch(/no longer available/i);
  });

  test('3 & 4. User A pays -> A1 becomes SOLD, User B cannot book A1', async () => {
    await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['A1'] });

    const bookingRes = await request(app)
      .post('/api/bookings/create')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['A1'] });

    expect(bookingRes.status).toBe(201);
    const bookingId = bookingRes.body._id;

    const payRes = await request(app)
      .post('/api/payments/process')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ bookingId, action: 'PAY' });

    expect(payRes.status).toBe(200);
    expect(payRes.body.booking.status).toBe('CONFIRMED');

    const seat = await Seat.findOne({ concertId: concert._id, seatNumber: 'A1' });
    expect(seat.status).toBe('SOLD');

    const holdResB = await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ concertId: concert._id, seatNumbers: ['A1'] });

    expect(holdResB.status).toBe(409);
  });

  test('5. User A cancels payment -> A1 becomes AVAILABLE again', async () => {
    await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['A1'] });

    const bookingRes = await request(app)
      .post('/api/bookings/create')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['A1'] });

    const cancelRes = await request(app)
      .post('/api/payments/process')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ bookingId: bookingRes.body._id, action: 'CANCEL' });

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('CANCELLED');

    const seat = await Seat.findOne({ concertId: concert._id, seatNumber: 'A1' });
    expect(seat.status).toBe('AVAILABLE');
    expect(seat.heldBy).toBeNull();
  });

  test('6. Hold expires after 5 minutes -> A1 automatically becomes AVAILABLE', async () => {
    await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['A1'] });

    // Simulate 5 minutes passing by backdating holdExpiresAt
    await Seat.updateOne(
      { concertId: concert._id, seatNumber: 'A1' },
      { $set: { holdExpiresAt: new Date(Date.now() - 1000) } }
    );

    const seatsRes = await request(app).get(`/api/seats/${concert._id}`);
    expect(seatsRes.status).toBe(200);
    const seatA1 = seatsRes.body.find((s) => s.seatNumber === 'A1');
    expect(seatA1.status).toBe('AVAILABLE');
    expect(seatA1.heldBy).toBeNull();
  });

  test('7. Concurrent requests for same seat -> only one user can hold it', async () => {
    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/seats/hold')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ concertId: concert._id, seatNumbers: ['B5'] }),
      request(app)
        .post('/api/seats/hold')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ concertId: concert._id, seatNumbers: ['B5'] }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([200, 409]);
  });

  test('8. User tries to pay after hold expires -> payment is rejected', async () => {
    await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['C1'] });

    const bookingRes = await request(app)
      .post('/api/bookings/create')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['C1'] });

    const pastDate = new Date(Date.now() - 5000);
    await Seat.updateOne(
      { concertId: concert._id, seatNumber: 'C1' },
      { $set: { holdExpiresAt: pastDate } }
    );
    await Booking.updateOne(
      { _id: bookingRes.body._id },
      { $set: { holdExpiresAt: pastDate } }
    );

    const payRes = await request(app)
      .post('/api/payments/process')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ bookingId: bookingRes.body._id, action: 'PAY' });

    expect(payRes.status).toBe(400);
    expect(payRes.body.message).toMatch(/expired/i);

    const seat = await Seat.findOne({ concertId: concert._id, seatNumber: 'C1' });
    expect(seat.status).toBe('AVAILABLE');
  });

  test('9. User B tries to release User A hold -> request is rejected', async () => {
    await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['D1'] });

    const releaseRes = await request(app)
      .post('/api/seats/release')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ concertId: concert._id, seatNumbers: ['D1'] });

    expect(releaseRes.status).toBe(403);
    expect(releaseRes.body.message).toMatch(/another user/i);

    const seat = await Seat.findOne({ concertId: concert._id, seatNumber: 'D1' });
    expect(seat.status).toBe('HELD');
    expect(seat.heldBy.toString()).toBe(userA._id);
  });

  test('10. Duplicate payment requests -> do not create duplicate confirmed bookings/payments', async () => {
    await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['E1', 'E2'] });

    const bookingRes = await request(app)
      .post('/api/bookings/create')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['E1', 'E2'] });

    const [pay1, pay2] = await Promise.all([
      request(app)
        .post('/api/payments/process')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ bookingId: bookingRes.body._id, action: 'PAY' }),
      request(app)
        .post('/api/payments/process')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ bookingId: bookingRes.body._id, action: 'PAY' }),
    ]);

    const statuses = [pay1.status, pay2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const payments = await Payment.find({ bookingId: bookingRes.body._id, status: 'SUCCESS' });
    expect(payments.length).toBe(1);
  });

  test('Multi-seat rollback: if one seat is unavailable, none of the requested seats are held', async () => {
    await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ concertId: concert._id, seatNumbers: ['F1'] });

    const holdResB = await request(app)
      .post('/api/seats/hold')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ concertId: concert._id, seatNumbers: ['F1', 'F2'] });

    expect(holdResB.status).toBe(409);

    const seatF2 = await Seat.findOne({ concertId: concert._id, seatNumber: 'F2' });
    expect(seatF2.status).toBe('AVAILABLE');
  });
});
