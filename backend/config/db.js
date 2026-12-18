const mongoose = require('mongoose');

const connectDB = async (retries = 3) => {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/concert-seat-booking';

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const conn = await mongoose.connect(uri, {
        family: 4, // Force IPv4 to avoid Windows Node.js IPv6 TLS handshake issues with Atlas
        serverSelectionTimeoutMS: 10000,
      });
      console.log(`MongoDB Connected: ${conn.connection.host}`);
      return;
    } catch (error) {
      console.error(`MongoDB Connection Attempt ${attempt}/${retries} Error: ${error.message}`);
      if (attempt < retries) {
        await new Promise((res) => setTimeout(res, 2000));
      } else {
        console.error(
          'Could not connect to MongoDB Atlas. Check your internet connection or Atlas Network Access IP whitelist (0.0.0.0/0).'
        );
        process.exit(1);
      }
    }
  }
};

module.exports = connectDB;
