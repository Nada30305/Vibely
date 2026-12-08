const Club = require('../model/club');
const { sequelize } = require('../config/db');
const { QueryTypes } = require('sequelize');
const { sanitizePlainText } = require('../utils/sanitize');

// GET ALL CLUBS
exports.getClubs = async (req, res) => {
  try {
    const search = sanitizePlainText(
      typeof req.query.search === 'string' ? req.query.search : req.query.keyword,
      100
    ).toLowerCase();
    const category = sanitizePlainText(req.query.category, 100);

    const clubs = await Club.findAll({
      order: [['createdAt', 'DESC'], ['id', 'DESC']]
    });

    const eventCountsRows = await sequelize.query(
      `SELECT club_id, COUNT(*) AS events_count
       FROM events
       WHERE status = 'published'
       GROUP BY club_id`,
      { type: QueryTypes.SELECT }
    );

    const eventCountsMap = new Map(
      eventCountsRows.map(row => [Number(row.club_id), Number(row.events_count || 0)])
    );

    // Ensure description/icon are never null and apply optional filters
    let safeClubs = clubs.map(c => {
      const plain = c.toJSON();
      plain.description = plain.description || '';
      plain.icon = plain.icon || '🎓';
      plain.events_count = eventCountsMap.get(Number(plain.id)) || 0;
      return plain;
    });

    if (category && category.toLowerCase() !== 'all') {
      safeClubs = safeClubs.filter(
        c => (c.category || '').toLowerCase() === category.toLowerCase()
      );
    }

    if (search) {
      safeClubs = safeClubs.filter(c =>
        (c.name || '').toLowerCase().includes(search) ||
        (c.description || '').toLowerCase().includes(search) ||
        (c.category || '').toLowerCase().includes(search)
      );
    }

    return res.status(200).json(safeClubs);
  } catch (error) {
    console.error('GET CLUBS ERROR:', error);
    return res.status(500).json({
      message: 'Error fetching clubs'
    });
  }
};

// GET SINGLE CLUB BY ID
exports.getClubById = async (req, res) => {
  try {
    const clubId = Number(req.params.id);
    if (!Number.isInteger(clubId) || clubId <= 0) {
      return res.status(400).json({ message: 'Invalid club ID' });
    }

    const club = await Club.findByPk(clubId);

    if (!club) {
      return res.status(404).json({ message: 'Club not found' });
    }

    const plain = club.toJSON();
    plain.description = plain.description || '';
    plain.icon = plain.icon || '🎓';

    let creator_name = null;
    if (plain.created_by) {
      const [creator] = await sequelize.query(
        'SELECT username FROM users WHERE id = :userId LIMIT 1',
        {
          replacements: { userId: Number(plain.created_by) },
          type: QueryTypes.SELECT
        }
      );
      creator_name = creator?.username || null;
    }

    const events = await sequelize.query(
      `SELECT
         e.id,
         e.title,
         e.description,
         e.category,
         e.start_date,
         e.end_date,
         e.capacity,
         e.available_seats,
         e.status,
         v.name AS venue_name,
         v.location AS location
       FROM events e
       LEFT JOIN venues v ON e.venue_id = v.id
       WHERE e.club_id = :clubId AND e.status = 'published'
       ORDER BY e.start_date ASC`,
      {
        replacements: { clubId },
        type: QueryTypes.SELECT
      }
    );

    return res.status(200).json({
      ...plain,
      creator_name,
      events_count: events.length,
      events
    });
  } catch (error) {
    console.error('GET CLUB BY ID ERROR:', error);
    return res.status(500).json({
      message: 'Error fetching club'
    });
  }
};

// CREATE CLUB
exports.createClub = async (req, res) => {
  try {
    const name = sanitizePlainText(req.body.name, 150);
    const description = sanitizePlainText(req.body.description, 2000);
    const category = sanitizePlainText(req.body.category, 100);
    const icon = sanitizePlainText(req.body.icon, 20) || '🎓';

    if (!name || !description || !category) {
      return res.status(400).json({
        message: 'Please fill all required fields'
      });
    }

    const club = await Club.create({
      name,
      description,
      category,
      icon,
      created_by: req.user?.id || null
    });

    const plain = club.toJSON();
    plain.description = plain.description || '';
    plain.icon = plain.icon || '🎓';
    plain.events_count = 0;

    return res.status(201).json({
      message: 'Club created successfully',
      club: plain
    });
  } catch (error) {
    console.error('CREATE CLUB ERROR:', error);
    return res.status(500).json({
      message: 'Error creating club'
    });
  }
};

// UPDATE CLUB
exports.updateClub = async (req, res) => {
  try {
    const clubId = Number(req.params.id);
    if (!Number.isInteger(clubId) || clubId <= 0) {
      return res.status(400).json({ message: 'Invalid club ID' });
    }

    const club = await Club.findByPk(clubId);

    if (!club) {
      return res.status(404).json({
        message: 'Club not found'
      });
    }

    const isAdmin = req.user?.role === 'admin';
    const isOwner = club.created_by && Number(club.created_by) === Number(req.user?.id);

    if (!isAdmin && !isOwner) {
      return res.status(403).json({
        message: 'You are not authorized to update this club'
      });
    }

    const updates = {};
    const nextName = sanitizePlainText(req.body.name, 150);
    const nextDescription = sanitizePlainText(req.body.description, 2000);
    const nextCategory = sanitizePlainText(req.body.category, 100);
    const nextIcon = sanitizePlainText(req.body.icon, 20);

    if (nextName) updates.name = nextName;
    if (nextDescription) updates.description = nextDescription;
    if (nextCategory) updates.category = nextCategory;
    if (nextIcon) updates.icon = nextIcon;

    await club.update(updates);

    return res.status(200).json({
      message: 'Club updated successfully',
      club
    });
  } catch (error) {
    console.error('UPDATE CLUB ERROR:', error);
    return res.status(500).json({
      message: 'Error updating club'
    });
  }
};

// DELETE CLUB
exports.deleteClub = async (req, res) => {
  try {
    const clubId = Number(req.params.id);
    if (!Number.isInteger(clubId) || clubId <= 0) {
      return res.status(400).json({ message: 'Invalid club ID' });
    }

    const club = await Club.findByPk(clubId);

    if (!club) {
      return res.status(404).json({
        message: 'Club not found'
      });
    }

    const isAdmin = req.user?.role === 'admin';
    const isOwner = club.created_by && Number(club.created_by) === Number(req.user?.id);

    if (!isAdmin && !isOwner) {
      return res.status(403).json({
        message: 'You are not authorized to delete this club'
      });
    }

    const [eventRef] = await sequelize.query(
      'SELECT COUNT(*) AS total FROM events WHERE club_id = :clubId',
      {
        replacements: { clubId: club.id },
        type: QueryTypes.SELECT
      }
    );

    if (Number(eventRef?.total || 0) > 0) {
      return res.status(409).json({
        message: 'Cannot delete club because it has associated events.'
      });
    }

    await club.destroy();

    return res.status(200).json({
      message: 'Club deleted successfully'
    });
  } catch (error) {
    console.error('DELETE CLUB ERROR:', error);
    return res.status(500).json({
      message: 'Error deleting club'
    });
  }
};

