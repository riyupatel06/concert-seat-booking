const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const Concert = require('../models/Concert');

const getHoldDurationMs = () => {
  const minutes = Number(process.env.HOLD_DURATION_MINUTES) || 5;
  return minutes * 60 * 1000;
};

/**
 * Releases all HELD seats whose holdExpiresAt <= now,
 * and marks any corresponding PENDING bookings as EXPIRED.
 * Broadcasts real-time updates via Socket.IO if provided.
 */
const releaseExpiredHolds = async (io = null, concertId = null) => {
  const now = new Date();
  const filter = {
    status: 'HELD',
    holdExpiresAt: { $lte: now },
  };
  if (concertId) {
    filter.concertId = concertId;
  }

  const expiredSeats = await Seat.find(filter).select('concertId seatNumber bookingId');
  if (expiredSeats.length === 0) {
    return 0;
  }

  const affectedConcertIds = [...new Set(expiredSeats.map((s) => s.concertId.toString()))];

  const updateResult = await Seat.updateMany(filter, {
    $set: {
      status: 'AVAILABLE',
      heldBy: null,
      holdExpiresAt: null,
      bookingId: null,
    },
  });

  // Expire any PENDING bookings whose hold time has passed
  const bookingFilter = {
    status: 'PENDING',
    holdExpiresAt: { $lte: now },
  };
  if (concertId) {
    bookingFilter.concertId = concertId;
  }
  await Booking.updateMany(bookingFilter, {
    $set: { status: 'EXPIRED', isProcessingPayment: false },
  });

  if (io && updateResult.modifiedCount > 0) {
    for (const cid of affectedConcertIds) {
      io.to(`concert:${cid}`).emit('seatsUpdated', {
        concertId: cid,
        reason: 'HOLD_EXPIRED',
      });
    }
  }

  return updateResult.modifiedCount;
};

/**
 * Atomically holds multiple seats for a user for 5 minutes.
 * If any requested seat cannot be held (already HELD or SOLD),
 * rolls back any seats held in this attempt so either all are held or none.
 */
const holdSeats = async ({ concertId, seatNumbers, userId, io = null }) => {
  if (!Array.isArray(seatNumbers) || seatNumbers.length === 0) {
    const err = new Error('Please select at least one seat');
    err.statusCode = 400;
    throw err;
  }

  const uniqueSeats = [...new Set(seatNumbers.map((s) => String(s).trim().toUpperCase()))];

  // Clean up expired holds before checking availability
  await releaseExpiredHolds(io, concertId);

  const concert = await Concert.findById(concertId);
  if (!concert) {
    const err = new Error('Concert not found');
    err.statusCode = 404;
    throw err;
  }

  // Verify all requested seat numbers exist in this concert
  const existingCount = await Seat.countDocuments({
    concertId,
    seatNumber: { $in: uniqueSeats },
  });
  if (existingCount !== uniqueSeats.length) {
    const err = new Error('One or more requested seat numbers do not exist');
    err.statusCode = 400;
    throw err;
  }

  const holdExpiresAt = new Date(Date.now() + getHoldDurationMs());

  // Atomic conditional update: only AVAILABLE seats can be transitioned to HELD
  const updateResult = await Seat.updateMany(
    {
      concertId,
      seatNumber: { $in: uniqueSeats },
      status: 'AVAILABLE',
    },
    {
      $set: {
        status: 'HELD',
        heldBy: userId,
        holdExpiresAt,
        bookingId: null,
      },
    }
  );

  // If not all requested seats were acquired, roll back ONLY the seats held in this attempt
  if (updateResult.modifiedCount !== uniqueSeats.length) {
    await Seat.updateMany(
      {
        concertId,
        seatNumber: { $in: uniqueSeats },
        status: 'HELD',
        heldBy: userId,
        holdExpiresAt,
      },
      {
        $set: {
          status: 'AVAILABLE',
          heldBy: null,
          holdExpiresAt: null,
          bookingId: null,
        },
      }
    );

    const err = new Error('One or more selected seats are no longer available');
    err.statusCode = 409;
    throw err;
  }

  const heldSeats = await Seat.find({
    concertId,
    seatNumber: { $in: uniqueSeats },
  }).sort({ seatNumber: 1 });

  if (io) {
    io.to(`concert:${concertId}`).emit('seatsUpdated', {
      concertId: concertId.toString(),
      reason: 'SEATS_HELD',
      seatNumbers: uniqueSeats,
    });
  }

  return {
    seats: heldSeats,
    holdExpiresAt,
  };
};

/**
 * Releases HELD seats back to AVAILABLE, verifying ownership.
 */
const releaseSeats = async ({ concertId, seatNumbers, userId, io = null }) => {
  if (!Array.isArray(seatNumbers) || seatNumbers.length === 0) {
    const err = new Error('Please provide seat numbers to release');
    err.statusCode = 400;
    throw err;
  }

  const uniqueSeats = [...new Set(seatNumbers.map((s) => String(s).trim().toUpperCase()))];

  await releaseExpiredHolds(io, concertId);

  // Check if any requested seat is currently held by another user
  const heldByOther = await Seat.findOne({
    concertId,
    seatNumber: { $in: uniqueSeats },
    status: 'HELD',
    heldBy: { $ne: userId },
  });

  if (heldByOther) {
    const err = new Error('You cannot release seats held by another user');
    err.statusCode = 403;
    throw err;
  }

  const releaseResult = await Seat.updateMany(
    {
      concertId,
      seatNumber: { $in: uniqueSeats },
      status: 'HELD',
      heldBy: userId,
    },
    {
      $set: {
        status: 'AVAILABLE',
        heldBy: null,
        holdExpiresAt: null,
        bookingId: null,
      },
    }
  );

  if (releaseResult.modifiedCount === 0) {
    const err = new Error('No active held seats found to release');
    err.statusCode = 400;
    throw err;
  }

  if (io) {
    io.to(`concert:${concertId}`).emit('seatsUpdated', {
      concertId: concertId.toString(),
      reason: 'SEATS_RELEASED',
      seatNumbers: uniqueSeats,
    });
  }

  return { releasedCount: releaseResult.modifiedCount };
};

module.exports = {
  getHoldDurationMs,
  releaseExpiredHolds,
  holdSeats,
  releaseSeats,
};
