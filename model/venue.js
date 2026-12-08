const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Venue = sequelize.define('Venue', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },

  name: {
    type: DataTypes.STRING(200),
    allowNull: false
  },

  location: {
    type: DataTypes.STRING(255),
    allowNull: true
  },

  capacity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 100
  },

  description: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'venues',
  timestamps: false
});

module.exports = Venue;
