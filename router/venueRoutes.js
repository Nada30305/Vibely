const express = require('express');
const router = express.Router();

const { getVenues } = require('../controller/venueController');

router.get('/', getVenues);

module.exports = router;