const Concert = require('../models/Concert');
const Seat = require('../models/Seat');
const { releaseExpiredHolds } = require('../services/seatService');

// GET /api/concerts
const getConcerts = async (req, res, next) => {
  try {
    const io = req.app.get('io');
    await releaseExpiredHolds(io);

    const concerts = await Concert.find().sort({ date: 1 }).lean();

    const concertsWithAvailability = await Promise.all(
      concerts.map(async (concert) => {
        const availableSeats = await Seat.countDocuments({
          concertId: concert._id,
          status: 'AVAILABLE',
        });
        return {
          ...concert,
          availableSeats,
        };
      })
    );

    res.json(concertsWithAvailability);
  } catch (error) {
    next(error);
  }
};

// GET /api/concerts/:id
const getConcertById = async (req, res, next) => {
  try {
    const io = req.app.get('io');
    await releaseExpiredHolds(io, req.params.id);

    const concert = await Concert.findById(req.params.id).lean();
    if (!concert) {
      return res.status(404).json({ message: 'Concert not found' });
    }

    const availableSeats = await Seat.countDocuments({
      concertId: concert._id,
      status: 'AVAILABLE',
    });

    res.json({
      ...concert,
      availableSeats,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getConcerts, getConcertById };
