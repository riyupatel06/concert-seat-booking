const mongoose = require('mongoose');

const seatSchema = new mongoose.Schema(
  {
    concertId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Concert',
      required: true,
      index: true,
    },
    seatNumber: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['AVAILABLE', 'HELD', 'SOLD'],
      default: 'AVAILABLE',
      index: true,
    },
    heldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    holdExpiresAt: {
      type: Date,
      default: null,
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
  },
  { timestamps: true }
);

// Prevent duplicate seat numbers within the same concert
seatSchema.index({ concertId: 1, seatNumber: 1 }, { unique: true });
// Speed up expired hold cleanup queries
seatSchema.index({ status: 1, holdExpiresAt: 1 });

module.exports = mongoose.model('Seat', seatSchema);
