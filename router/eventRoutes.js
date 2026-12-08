const express = require('express');
const router = express.Router();

const verifyToken = require('../middelware/authMiddleware');
const { requireAdmin } = verifyToken;
const { searchEvents } = require('../controller/eventSearchController');
const {
  getAllEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent
} = require('../controller/eventController');

// Public: search published events
router.get('/search', searchEvents);

// Public: list events and get event details (keep /:id after /search)
router.get('/', getAllEvents);
router.get('/:id', getEventById);

// Admin-only: create, update and cancel events
router.post('/', verifyToken, requireAdmin, createEvent);
router.put('/:id', verifyToken, requireAdmin, updateEvent);
router.delete('/:id', verifyToken, requireAdmin, deleteEvent);

module.exports = router;
