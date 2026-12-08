const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Club = sequelize.define('Club', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },

  name: {
    type: DataTypes.STRING(150),
    allowNull: false
  },

  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },

  category: {
    type: DataTypes.STRING(255),
    allowNull: false,
    defaultValue: 'General'
  },

  icon: {
    type: DataTypes.STRING(255),
    allowNull: true,
    defaultValue: '🎓'
  },

  created_by: {
    type: DataTypes.INTEGER,
    allowNull: true
  }
}, {
  tableName: 'clubs',
  timestamps: true,
  // Map Sequelize camelCase timestamps → snake_case DB columns
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
});

module.exports = Club;
