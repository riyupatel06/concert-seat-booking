const Booking = require('../models/Booking');
const Concert = require('../models/Concert');
const Seat = require('../models/Seat');
const { releaseExpiredHolds } = require('../services/seatService');

// POST /api/bookings/create
const createBooking = async (req, res, next) => {
  try {
    const { concertId, seatNumbers } = req.body;
    const io = req.app.get('io');

    if (!concertId || !Array.isArray(seatNumbers) || seatNumbers.length === 0) {
      return res.status(400).json({ message: 'concertId and seatNumbers are required' });
    }

    const uniqueSeats = [...new Set(seatNumbers.map((s) => String(s).trim().toUpperCase()))];

    // Release expired holds first
    await releaseExpiredHolds(io, concertId);

    const concert = await Concert.findById(concertId);
    if (!concert) {
      return res.status(404).json({ message: 'Concert not found' });
    }

    const now = new Date();
    // Verify all requested seats are currently HELD by this user and not expired
    const heldSeats = await Seat.find({
      concertId,
      seatNumber: { $in: uniqueSeats },
      status: 'HELD',
      heldBy: req.user._id,
      holdExpiresAt: { $gt: now },
    });

    if (heldSeats.length !== uniqueSeats.length) {
      return res.status(409).json({
        message: 'One or more seats are not actively held by you or your hold has expired',
      });
    }

    // Use the earliest holdExpiresAt among the held seats
    const holdExpiresAt = heldSeats.reduce(
      (min, seat) => (seat.holdExpiresAt < min ? seat.holdExpiresAt : min),
      heldSeats[0].holdExpiresAt
    );

    // Always calculate totalAmount on the backend
    const totalAmount = concert.ticketPrice * uniqueSeats.length;

    const booking = await Booking.create({
      userId: req.user._id,
      concertId,
      seats: uniqueSeats,
      totalAmount,
      status: 'PENDING',
      holdExpiresAt,
    });

    // Atomically link bookingId to the held seats
    const linkResult = await Seat.updateMany(
      {
        concertId,
        seatNumber: { $in: uniqueSeats },
        status: 'HELD',
        heldBy: req.user._id,
        holdExpiresAt: { $gt: new Date() },
      },
      {
        $set: { bookingId: booking._id },
      }
    );

    if (linkResult.modifiedCount !== uniqueSeats.length) {
      // Hold expired mid-request; expire booking and abort
      await Booking.findByIdAndUpdate(booking._id, { status: 'EXPIRED' });
      await releaseExpiredHolds(io, concertId);
      return res.status(409).json({
        message: 'Seat hold expired while creating booking. Please select seats again.',
      });
    }

    const populatedBooking = await Booking.findById(booking._id).populate(
      'concertId',
      'title venue date ticketPrice'
    );

    res.status(201).json(populatedBooking);
  } catch (error) {
    next(error);
  }
};

// GET /api/bookings/my-bookings
const getMyBookings = async (req, res, next) => {
  try {
    const io = req.app.get('io');
    await releaseExpiredHolds(io);

    const bookings = await Booking.find({ userId: req.user._id })
      .populate('concertId', 'title venue date ticketPrice')
      .sort({ createdAt: -1 });

    res.json(bookings);
  } catch (error) {
    next(error);
  }
};

// GET /api/bookings/:id
const getBookingById = async (req, res, next) => {
  try {
    const io = req.app.get('io');
    await releaseExpiredHolds(io);

    const booking = await Booking.findById(req.params.id).populate(
      'concertId',
      'title venue date ticketPrice'
    );

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found' });
    }

    if (booking.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to view this booking' });
    }

    res.json(booking);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBooking,
  getMyBookings,
  getBookingById,
};
