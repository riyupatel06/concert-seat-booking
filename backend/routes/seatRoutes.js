const express = require('express');
const router = express.Router();
const {
  getSeatsByConcert,
  holdSeatsController,
  releaseSeatsController,
} = require('../controllers/seatController');
const { protect } = require('../middleware/authMiddleware');

router.get('/:concertId', getSeatsByConcert);
router.post('/hold', protect, holdSeatsController);
router.post('/release', protect, releaseSeatsController);

module.exports = router;
