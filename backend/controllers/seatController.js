const Seat = require('../models/Seat');
const Concert = require('../models/Concert');
const { releaseExpiredHolds, holdSeats, releaseSeats } = require('../services/seatService');

// Sort seat numbers naturally: A1..A10, B1..B10, ...
const sortSeats = (seats) => {
  return seats.sort((a, b) => {
    const rowA = a.seatNumber.charAt(0);
    const rowB = b.seatNumber.charAt(0);
    if (rowA !== rowB) return rowA.localeCompare(rowB);
    const numA = parseInt(a.seatNumber.slice(1), 10);
    const numB = parseInt(b.seatNumber.slice(1), 10);
    return numA - numB;
  });
};

// GET /api/seats/:concertId
const getSeatsByConcert = async (req, res, next) => {
  try {
    const { concertId } = req.params;
    const io = req.app.get('io');

    const concert = await Concert.findById(concertId);
    if (!concert) {
      return res.status(404).json({ message: 'Concert not found' });
    }

    await releaseExpiredHolds(io, concertId);

    const seats = await Seat.find({ concertId }).lean();
    sortSeats(seats);

    res.json(seats);
  } catch (error) {
    next(error);
  }
};

// POST /api/seats/hold
const holdSeatsController = async (req, res, next) => {
  try {
    const { concertId, seatNumbers } = req.body;
    const io = req.app.get('io');

    if (!concertId) {
      return res.status(400).json({ message: 'concertId is required' });
    }

    const result = await holdSeats({
      concertId,
      seatNumbers,
      userId: req.user._id,
      io,
    });

    res.status(200).json({
      message: 'Seats held successfully for 5 minutes',
      holdExpiresAt: result.holdExpiresAt,
      seats: result.seats,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/seats/release
const releaseSeatsController = async (req, res, next) => {
  try {
    const { concertId, seatNumbers } = req.body;
    const io = req.app.get('io');

    if (!concertId) {
      return res.status(400).json({ message: 'concertId is required' });
    }

    const result = await releaseSeats({
      concertId,
      seatNumbers,
      userId: req.user._id,
      io,
    });

    res.json({
      message: 'Seats released successfully',
      releasedCount: result.releasedCount,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSeatsByConcert,
  holdSeatsController,
  releaseSeatsController,
};
