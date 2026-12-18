const mongoose = require('mongoose');

const concertSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Concert title is required'],
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true,
    },
    date: {
      type: Date,
      required: [true, 'Concert date is required'],
    },
    ticketPrice: {
      type: Number,
      required: [true, 'Ticket price is required'],
      min: [1, 'Ticket price must be positive'],
    },
    totalSeats: {
      type: Number,
      required: true,
      default: 100,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Concert', concertSchema);
