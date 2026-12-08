
const express = require('express');
const router = express.Router();

const {
  getClubs,
  getClubById,
  createClub,
  updateClub,
  deleteClub
} = require('../controller/clubcontroller');

const verifyToken = require('../middelware/authMiddleware');

// GET ALL CLUBS – public so the home page can list clubs without login
router.get('/', getClubs);

// GET SINGLE CLUB BY ID – public
router.get('/:id', getClubById);

// CREATE CLUB – requires auth
router.post('/', verifyToken, createClub);

// UPDATE CLUB – requires auth
router.put('/:id', verifyToken, updateClub);

// DELETE CLUB – requires auth
router.delete('/:id', verifyToken, deleteClub);

module.exports = router;
