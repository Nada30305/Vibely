const { sequelize } = require('../config/db');
const { QueryTypes } = require('sequelize');
const User = require('../model/user');

const getAdminStats = async (req, res) => {
  try {
    const [users] = await sequelize.query(
      'SELECT COUNT(*) AS totalUsers FROM users',
      { type: QueryTypes.SELECT }
    );

    const [clubs] = await sequelize.query(
      'SELECT COUNT(*) AS totalClubs FROM clubs',
      { type: QueryTypes.SELECT }
    );

    const [events] = await sequelize.query(
      'SELECT COUNT(*) AS totalEvents FROM events',
      { type: QueryTypes.SELECT }
    );

    const [reservations] = await sequelize.query(
      `SELECT
         COUNT(*) AS totalReservations,
         SUM(CASE WHEN status = 'booked' THEN 1 ELSE 0 END) AS bookedReservations,
         SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelledReservations
       FROM tickets`,
      { type: QueryTypes.SELECT }
    );

    return res.status(200).json({
      success: true,
      totalUsers: Number(users?.totalUsers || 0),
      totalClubs: Number(clubs?.totalClubs || 0),
      totalEvents: Number(events?.totalEvents || 0),
      totalReservations: Number(reservations?.totalReservations || 0),
      bookedReservations: Number(reservations?.bookedReservations || 0),
      cancelledReservations: Number(reservations?.cancelledReservations || 0)
    });
  } catch (error) {
    console.error('Admin statistics error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load admin statistics'
    });
  }
};

const getUsers = async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: ['id', 'username', 'email', 'role', 'created_at'],
      order: [['id', 'DESC']]
    });

    return res.status(200).json(users);
  } catch (error) {
    console.error('Get users error:', error);
    return res.status(500).json({
      message: 'Failed to load users'
    });
  }
};

const updateUserRole = async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    const { role } = req.body;

    if (!['user', 'admin'].includes(role)) {
      return res.status(400).json({
        message: 'Role must be user or admin'
      });
    }

    if (targetId === Number(req.user.id) && role !== 'admin') {
      return res.status(400).json({
        message: 'You cannot remove your own admin role'
      });
    }

    const user = await User.findByPk(targetId, {
      attributes: ['id', 'username', 'email', 'role', 'created_at']
    });

    if (!user) {
      return res.status(404).json({
        message: 'User not found'
      });
    }

    await user.update({ role });

    return res.status(200).json({
      message: 'User role updated successfully',
      user
    });
  } catch (error) {
    console.error('Update user role error:', error);
    return res.status(500).json({
      message: 'Failed to update user role'
    });
  }
};

module.exports = {
  getAdminStats,
  getUsers,
  updateUserRole
};
