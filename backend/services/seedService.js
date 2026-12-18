const Concert = require('../models/Concert');
const Seat = require('../models/Seat');
const User = require('../models/User');

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
const SEATS_PER_ROW = 10;

const generateSeatNumbers = () => {
  const seatNumbers = [];
  for (const row of ROWS) {
    for (let num = 1; num <= SEATS_PER_ROW; num++) {
      seatNumbers.push(`${row}${num}`);
    }
  }
  return seatNumbers;
};

const createSeatsForConcert = async (concertId) => {
  const seatNumbers = generateSeatNumbers();
  const seatDocs = seatNumbers.map((seatNumber) => ({
    concertId,
    seatNumber,
    status: 'AVAILABLE',
  }));
  await Seat.insertMany(seatDocs);
};

const seedDatabase = async () => {
  const existingConcerts = await Concert.countDocuments();
  if (existingConcerts === 0) {
    const sampleConcerts = [
      {
        title: 'Arijit Singh Live in Concert',
        description:
          'Experience an unforgettable evening of soulful melodies and blockbuster hits live on stage.',
        venue: 'DY Patil Stadium, Mumbai',
        date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        ticketPrice: 1500,
        totalSeats: 100,
      },
      {
        title: 'Coldplay: Music of the Spheres',
        description:
          'A dazzling stadium show with laser lights, interactive wristbands, and timeless anthems.',
        venue: 'Narendra Modi Stadium, Ahmedabad',
        date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        ticketPrice: 2500,
        totalSeats: 100,
      },
      {
        title: 'Sunburn Arena: Electronic Night',
        description:
          'High-energy EDM festival featuring top international DJs and immersive visual production.',
        venue: 'JLN Stadium, New Delhi',
        date: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000),
        ticketPrice: 1200,
        totalSeats: 100,
      },
    ];

    const createdConcerts = await Concert.insertMany(sampleConcerts);
    for (const concert of createdConcerts) {
      await createSeatsForConcert(concert._id);
    }
    console.log(`Seeded ${createdConcerts.length} concerts with 100 seats each.`);
  }

  // Create a demo user for quick testing if no users exist
  const existingUsers = await User.countDocuments();
  if (existingUsers === 0) {
    await User.create({
      name: 'Demo User',
      email: 'demo@concert.com',
      password: 'password123',
    });
    console.log('Seeded demo user: demo@concert.com / password123');
  }
};

module.exports = { seedDatabase, createSeatsForConcert, generateSeatNumbers };
