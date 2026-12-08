const jwt = require('jsonwebtoken');
const User = require('../model/user');

const JWT_SECRET = process.env.JWT_SECRET || 'VIBELY_SECRET_KEY';

const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        message: 'Access denied. Authentication token required.'
      });
    }

    const token = authHeader.split(' ')[1]?.trim();
    if (!token) {
      return res.status(401).json({
        message: 'Access denied. Authentication token required.'
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findByPk(decoded.id, {
      attributes: ['id', 'username', 'email', 'role']
    });

    if (!user) {
      return res.status(401).json({
        message: 'Account no longer exists. Please log in again.'
      });
    }

    req.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role
    };

    return next();
  } catch (error) {
    const message = error.name === 'TokenExpiredError'
      ? 'Session expired. Please log in again.'
      : 'Invalid or expired token.';

    return res.status(401).json({ message });
  }
};

const requireAdmin = async (req, res, next) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({
        message: 'Access denied. Authentication required.'
      });
    }

    if (req.user.role !== 'admin') {
      return res.status(403).json({
        message: 'Access denied. Admin privileges required.'
      });
    }

    return next();
  } catch (error) {
    return res.status(500).json({
      message: 'Authorization check failed.'
    });
  }
};

verifyToken.verifyToken = verifyToken;
verifyToken.requireAdmin = requireAdmin;

module.exports = verifyToken;
