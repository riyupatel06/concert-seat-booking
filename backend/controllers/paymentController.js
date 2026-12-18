const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Seat = require('../models/Seat');
const { releaseExpiredHolds } = require('../services/seatService');

// POST /api/payments/process
const processPayment = async (req, res, next) => {
  try {
    const { bookingId, action = 'PAY' } = req.body;
    const io = req.app.get('io');

    if (!bookingId) {
      return res.status(400).json({ message: 'bookingId is required' });
    }

    const normalizedAction = String(action).toUpperCase();
    if (!['PAY', 'CANCEL', 'FAIL'].includes(normalizedAction)) {
      return res.status(400).json({ message: 'Invalid payment action. Use PAY, CANCEL, or FAIL' });
    }

    // Release expired holds before attempting payment
    await releaseExpiredHolds(io);

    // Atomically claim the booking for payment processing to prevent duplicate concurrent requests
    const booking = await Booking.findOneAndUpdate(
      {
        _id: bookingId,
        userId: req.user._id,
        status: 'PENDING',
        isProcessingPayment: false,
      },
      {
        $set: { isProcessingPayment: true },
      },
      { new: true }
    );

    if (!booking) {
      const existing = await Booking.findById(bookingId);
      if (!existing) {
        return res.status(404).json({ message: 'Booking not found' });
      }
      if (existing.userId.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: 'Not authorized to pay for this booking' });
      }
      if (existing.status === 'CONFIRMED') {
        return res.status(409).json({
          message: 'Booking is already confirmed. Duplicate payment prevented.',
        });
      }
      if (existing.status === 'EXPIRED') {
        return res.status(400).json({
          message: 'Your seat hold has expired. Please select seats again.',
        });
      }
      if (existing.status === 'CANCELLED') {
        return res.status(400).json({
          message: 'This booking was cancelled.',
        });
      }
      return res.status(409).json({
        message: 'Payment is already being processed for this booking',
      });
    }

    const now = new Date();

    // Verify hold has not expired
    if (booking.holdExpiresAt <= now) {
      await Booking.findByIdAndUpdate(booking._id, {
        status: 'EXPIRED',
        isProcessingPayment: false,
      });
      await Seat.updateMany(
        {
          concertId: booking.concertId,
          seatNumber: { $in: booking.seats },
          status: 'HELD',
          heldBy: req.user._id,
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

      if (io) {
        io.to(`concert:${booking.concertId}`).emit('seatsUpdated', {
          concertId: booking.concertId.toString(),
          reason: 'HOLD_EXPIRED',
        });
      }

      return res.status(400).json({
        message: 'Seat hold has expired. Seats have been released.',
      });
    }

    // Handle CANCEL or FAIL action: release seats and record payment status
    if (normalizedAction === 'CANCEL' || normalizedAction === 'FAIL') {
      await Seat.updateMany(
        {
          concertId: booking.concertId,
          seatNumber: { $in: booking.seats },
          status: 'HELD',
          heldBy: req.user._id,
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

      const updatedBooking = await Booking.findByIdAndUpdate(
        booking._id,
        { status: 'CANCELLED', isProcessingPayment: false },
        { new: true }
      ).populate('concertId', 'title venue date ticketPrice');

      const payment = await Payment.create({
        bookingId: booking._id,
        userId: req.user._id,
        amount: booking.totalAmount,
        status: normalizedAction === 'CANCEL' ? 'CANCELLED' : 'FAILED',
      });

      if (io) {
        io.to(`concert:${booking.concertId}`).emit('seatsUpdated', {
          concertId: booking.concertId.toString(),
          reason: 'PAYMENT_CANCELLED',
          seatNumbers: booking.seats,
        });
      }

      return res.status(200).json({
        message:
          normalizedAction === 'CANCEL'
            ? 'Payment cancelled and held seats released'
            : 'Payment failed and held seats released',
        booking: updatedBooking,
        payment,
      });
    }

    // Handle PAY (success): atomically transition seats from HELD -> SOLD
    const seatUpdate = await Seat.updateMany(
      {
        concertId: booking.concertId,
        seatNumber: { $in: booking.seats },
        status: 'HELD',
        heldBy: req.user._id,
        holdExpiresAt: { $gt: now },
      },
      {
        $set: {
          status: 'SOLD',
          bookingId: booking._id,
        },
      }
    );

    if (seatUpdate.modifiedCount !== booking.seats.length) {
      // Safeguard: never confirm payment if any seat was not secured
      await Booking.findByIdAndUpdate(booking._id, {
        status: 'EXPIRED',
        isProcessingPayment: false,
      });
      await releaseExpiredHolds(io, booking.concertId);
      return res.status(409).json({
        message: 'Could not secure all seats. Your hold may have expired.',
      });
    }

    const payment = await Payment.create({
      bookingId: booking._id,
      userId: req.user._id,
      amount: booking.totalAmount,
      status: 'SUCCESS',
    });

    const confirmedBooking = await Booking.findByIdAndUpdate(
      booking._id,
      { status: 'CONFIRMED', isProcessingPayment: false },
      { new: true }
    ).populate('concertId', 'title venue date ticketPrice');

    if (io) {
      io.to(`concert:${booking.concertId}`).emit('seatsUpdated', {
        concertId: booking.concertId.toString(),
        reason: 'SEATS_SOLD',
        seatNumbers: booking.seats,
      });
    }

    return res.status(200).json({
      message: 'Payment successful! Booking confirmed.',
      booking: confirmedBooking,
      payment,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { processPayment };
