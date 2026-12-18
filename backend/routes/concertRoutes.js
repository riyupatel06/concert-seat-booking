const express = require('express');
const router = express.Router();
const { getConcerts, getConcertById } = require('../controllers/concertController');

router.get('/', getConcerts);
router.get('/:id', getConcertById);

module.exports = router;
