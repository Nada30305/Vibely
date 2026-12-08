const express = require('express');
const router = express.Router();

const verifyToken = require('../middelware/authMiddleware');
const { requireAdmin } = verifyToken;
const {
  getAdminStats,
  getUsers,
  updateUserRole
} = require('../controller/admincontroller');

router.use(verifyToken, requireAdmin);

router.get('/stats', getAdminStats);
router.get('/users', getUsers);
router.patch('/users/:id/role', updateUserRole);

module.exports = router;
