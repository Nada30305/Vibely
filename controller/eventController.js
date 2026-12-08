const Event = require('../model/Event');
const Club = require('../model/club');
const { sequelize } = require('../config/db');
const { QueryTypes } = require('sequelize');
const { sanitizePlainText, sanitizeRichText } = require('../utils/sanitize');

// GET ALL EVENTS (includes venue/club names & popularity)
const getAllEvents = async (req, res) => {
  try {
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const conditions = [];
    const replacements = {};

    if (statusFilter && ['draft', 'published', 'cancelled'].includes(statusFilter)) {
      conditions.push('e.status = :status');
      replacements.status = statusFilter;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const events = await sequelize.query(
      `SELECT
         e.id,
         e.club_id,
         e.venue_id,
         e.created_by,
         e.title,
         e.description,
         e.category,
         e.start_date,
         e.end_date,
         e.capacity,
         e.available_seats,
         e.status,
         e.created_at,
         c.name AS club_name,
         v.name AS venue_name,
         v.location AS location,
         COALESCE(t.popularity, 0) AS popularity
       FROM events e
       LEFT JOIN clubs c ON e.club_id = c.id
       LEFT JOIN venues v ON e.venue_id = v.id
       LEFT JOIN (
         SELECT event_id, COUNT(*) AS popularity
         FROM tickets
         WHERE status = 'booked'
         GROUP BY event_id
       ) t ON e.id = t.event_id
       ${whereClause}
       ORDER BY e.start_date DESC`,
      {
        replacements,
        type: QueryTypes.SELECT
      }
    );

    return res.status(200).json({
      success: true,
      count: events.length,
      data: events
    });
  } catch (error) {
    console.error('GET EVENTS ERROR:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching events.'
    });
  }
};

// GET EVENT BY ID
const getEventById = async (req, res) => {
  try {
    const eventId = Number(req.params.id);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid event ID.'
      });
    }

    const events = await sequelize.query(
      `SELECT
         e.id,
         e.club_id,
         e.venue_id,
         e.created_by,
         e.title,
         e.description,
         e.category,
         e.start_date,
         e.end_date,
         e.capacity,
         e.available_seats,
         e.status,
         e.created_at,
         c.name AS club_name,
         v.name AS venue_name,
         v.location AS location,
         COALESCE(t.popularity, 0) AS popularity
       FROM events e
       LEFT JOIN clubs c ON e.club_id = c.id
       LEFT JOIN venues v ON e.venue_id = v.id
       LEFT JOIN (
         SELECT event_id, COUNT(*) AS popularity
         FROM tickets
         WHERE status = 'booked'
         GROUP BY event_id
       ) t ON e.id = t.event_id
       WHERE e.id = :id
       LIMIT 1`,
      {
        replacements: { id: eventId },
        type: QueryTypes.SELECT
      }
    );

    if (events.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Event not found.'
      });
    }

    return res.status(200).json({
      success: true,
      data: events[0]
    });
  } catch (error) {
    console.error('GET EVENT BY ID ERROR:', error);
    return res.status(500).json({
      success: false,
      message: 'Error fetching event details.'
    });
  }
};

// CREATE EVENT
const createEvent = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      start_date,
      end_date,
      venue_id,
      capacity,
      club_id
    } = req.body;

    const user_id = req.user?.id;

    if (!user_id) {
      return res.status(401).json({ message: 'Please login first.' });
    }

    if (req.user?.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied. Admin privileges required.' });
    }

    const cleanTitle = sanitizePlainText(title, 200);
    const cleanDescription = sanitizeRichText(description || '', 5000);
    const cleanCategory = sanitizePlainText(category || '', 100);

    if (
      !cleanTitle ||
      !start_date ||
      !end_date ||
      !venue_id ||
      !capacity ||
      !club_id
    ) {
      return res.status(400).json({
        message: 'Title, dates, club, venue and capacity are required.'
      });
    }

    const start = new Date(start_date);
    const end = new Date(end_date);
    const seats = Number(capacity);
    const venueId = Number(venue_id);
    const clubId = Number(club_id);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      return res.status(400).json({
        message: 'Please provide valid event dates.'
      });
    }

    if (!Number.isInteger(seats) || seats <= 0) {
      return res.status(400).json({
        message: 'Capacity must be a positive number.'
      });
    }

    if (!Number.isInteger(venueId) || venueId <= 0 || !Number.isInteger(clubId) || clubId <= 0) {
      return res.status(400).json({
        message: 'Valid club_id and venue_id are required.'
      });
    }

    const venueRows = await sequelize.query(
      'SELECT id, capacity FROM venues WHERE id = :id LIMIT 1',
      {
        replacements: { id: venueId },
        type: QueryTypes.SELECT
      }
    );

    if (venueRows.length === 0) {
      return res.status(404).json({ message: 'Venue not found.' });
    }

    if (seats > Number(venueRows[0].capacity)) {
      return res.status(400).json({
        message: 'Event capacity cannot exceed venue capacity.'
      });
    }

    const club = await Club.findByPk(clubId);

    if (!club) {
      return res.status(404).json({
        message: `Club with ID ${clubId} does not exist.`
      });
    }

    const event = await Event.create({
      club_id: clubId,
      venue_id: venueId,
      created_by: user_id,
      title: cleanTitle,
      description: cleanDescription,
      category: cleanCategory,
      start_date: start,
      end_date: end,
      capacity: seats,
      available_seats: seats,
      status: 'published'
    });

    return res.status(201).json({
      success: true,
      message: 'Event created and published successfully.',
      event
    });
  } catch (error) {
    console.error('CREATE EVENT ERROR:', error);

    return res.status(500).json({
      message: 'Error creating event.'
    });
  }
};

// UPDATE EVENT
const updateEvent = async (req, res) => {
  try {
    const event = await Event.findByPk(req.params.id);

    if (!event) {
      return res.status(404).json({ message: 'Event not found.' });
    }

    const userId = Number(req.user?.id);
    const isAdmin = req.user?.role === 'admin';

    if (!isAdmin && Number(event.created_by) !== userId) {
      return res.status(403).json({
        message: 'You cannot edit this event.'
      });
    }

    const {
      title,
      description,
      category,
      start_date,
      end_date,
      venue_id,
      club_id,
      capacity,
      status
    } = req.body;

    const [bookedRow] = await sequelize.query(
      "SELECT COUNT(*) AS bookedCount FROM tickets WHERE event_id = :eventId AND status = 'booked'",
      {
        replacements: { eventId: event.id },
        type: QueryTypes.SELECT
      }
    );
    const bookedSeats = Number(bookedRow?.bookedCount || 0);

    const newCapacity = capacity === undefined
      ? Number(event.capacity)
      : Number(capacity);

    if (
      !Number.isInteger(newCapacity) ||
      newCapacity <= 0 ||
      newCapacity < bookedSeats
    ) {
      return res.status(400).json({
        message: 'Invalid capacity. It cannot be less than booked seats.'
      });
    }

    const newStart = start_date ? new Date(start_date) : new Date(event.start_date);
    const newEnd = end_date ? new Date(end_date) : new Date(event.end_date);

    if (
      Number.isNaN(newStart.getTime()) ||
      Number.isNaN(newEnd.getTime()) ||
      newEnd <= newStart
    ) {
      return res.status(400).json({
        message: 'Please provide valid event dates.'
      });
    }

    const newVenueId = venue_id === undefined
      ? Number(event.venue_id)
      : Number(venue_id);

    const venueRows = await sequelize.query(
      'SELECT id, capacity FROM venues WHERE id = :id LIMIT 1',
      {
        replacements: { id: newVenueId },
        type: QueryTypes.SELECT
      }
    );

    if (
      venueRows.length === 0 ||
      newCapacity > Number(venueRows[0].capacity)
    ) {
      return res.status(400).json({
        message: 'Invalid venue or event capacity exceeds venue capacity.'
      });
    }

    const newClubId = club_id === undefined
      ? Number(event.club_id)
      : Number(club_id);

    if (club_id !== undefined) {
      const club = await Club.findByPk(newClubId);
      if (!club) {
        return res.status(404).json({
          message: `Club with ID ${newClubId} does not exist.`
        });
      }
    }

    let nextStatus = event.status;
    if (status !== undefined) {
      if (!['draft', 'published', 'cancelled'].includes(status)) {
        return res.status(400).json({
          message: 'Invalid event status.'
        });
      }
      nextStatus = status;
    }

    await event.update({
      title: title === undefined ? event.title : (sanitizePlainText(title, 200) || event.title),
      description: description === undefined ? event.description : sanitizeRichText(description, 5000),
      category: category === undefined ? event.category : sanitizePlainText(category, 100),
      start_date: newStart,
      end_date: newEnd,
      venue_id: newVenueId,
      club_id: newClubId,
      capacity: newCapacity,
      available_seats: newCapacity - bookedSeats,
      status: nextStatus
    });

    return res.status(200).json({
      success: true,
      message: 'Event updated successfully.',
      event
    });
  } catch (error) {
    console.error('UPDATE EVENT ERROR:', error);

    return res.status(500).json({
      message: 'Error updating event.'
    });
  }
};

// DELETE EVENT (soft delete: mark as cancelled)
const deleteEvent = async (req, res) => {
  try {
    const event = await Event.findByPk(req.params.id);

    if (!event) {
      return res.status(404).json({ message: 'Event not found.' });
    }

    const userId = Number(req.user?.id);
    const isAdmin = req.user?.role === 'admin';

    if (!isAdmin && Number(event.created_by) !== userId) {
      return res.status(403).json({
        message: 'You cannot cancel this event.'
      });
    }

    await event.update({ status: 'cancelled' });

    return res.status(200).json({
      success: true,
      message: 'Event cancelled successfully.'
    });
  } catch (error) {
    console.error('DELETE EVENT ERROR:', error);

    return res.status(500).json({
      message: 'Error cancelling event.'
    });
  }
};

module.exports = {
  getAllEvents,
  getEventById,
  createEvent,
  updateEvent,
  deleteEvent
};
