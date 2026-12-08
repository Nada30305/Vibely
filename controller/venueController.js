const { sequelize } = require('../config/db');
const { QueryTypes } = require('sequelize');

const getVenues = async (req, res) => {
  try {
    const venues = await sequelize.query(
      `SELECT id, name, location, capacity, description
       FROM venues
       ORDER BY name ASC`,
      {
        type: QueryTypes.SELECT
      }
    );

    return res.status(200).json(venues);

  } catch (error) {
    console.error('GET VENUES ERROR:', error);

    return res.status(500).json({
      message: 'Unable to load venues.'
    });
  }
};

module.exports = { getVenues };