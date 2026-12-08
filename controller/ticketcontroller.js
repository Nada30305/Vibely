const { QueryTypes } = require("sequelize");
const { randomUUID } = require("crypto");
const QRCode = require("qrcode");

const { sequelize } = require("../config/db");
const Ticket = require("../model/ticket");

async function generateTicketQr(ticketCode) {
  if (!ticketCode) return null;
  return QRCode.toDataURL(String(ticketCode), {
    width: 240,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#3E2618",
      light: "#FFFFFF",
    },
  });
}

// ==========================================
// 1. CREATE TICKET + BOOKING (max 3 per user per event)
// ==========================================

const MAX_TICKETS_PER_USER_EVENT = 3;

exports.createTicket = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const event_id = Number(req.body.event_id);
    const quantity = req.body.quantity === undefined ? 1 : Number(req.body.quantity);
    const user_id = Number(req.user?.id);

    if (!user_id) {
      await transaction.rollback();
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (!Number.isInteger(event_id) || event_id <= 0) {
      await transaction.rollback();
      return res.status(400).json({
        message: "Valid event_id is required",
      });
    }

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_TICKETS_PER_USER_EVENT) {
      await transaction.rollback();
      return res.status(400).json({
        message: `Ticket quantity must be between 1 and ${MAX_TICKETS_PER_USER_EVENT}.`,
      });
    }

    // Lock event row to prevent simultaneous overbooking
    const events = await sequelize.query(
      `SELECT id, capacity, available_seats, status
       FROM events
       WHERE id = :event_id
       FOR UPDATE`,
      {
        replacements: { event_id },
        type: QueryTypes.SELECT,
        transaction,
      }
    );

    if (events.length === 0) {
      await transaction.rollback();
      return res.status(404).json({
        message: "Event not found",
      });
    }

    if (events[0].status !== "published") {
      await transaction.rollback();
      return res.status(400).json({
        message: "Cannot book a ticket for an unpublished or cancelled event",
      });
    }

    // Enforce max 3 active tickets per user, per event (across single or multiple bookings)
    const existingTickets = await sequelize.query(
      `SELECT id
       FROM tickets
       WHERE user_id = :user_id
       AND event_id = :event_id
       AND status = 'booked'
       FOR UPDATE`,
      {
        replacements: { user_id, event_id },
        type: QueryTypes.SELECT,
        transaction,
      }
    );

    const existingCount = existingTickets.length;

    if (existingCount >= MAX_TICKETS_PER_USER_EVENT) {
      await transaction.rollback();
      return res.status(409).json({
        message: `You have reached the maximum limit of ${MAX_TICKETS_PER_USER_EVENT} tickets for this event.`,
      });
    }

    if (existingCount + quantity > MAX_TICKETS_PER_USER_EVENT) {
      const remainingAllowed = MAX_TICKETS_PER_USER_EVENT - existingCount;
      await transaction.rollback();
      return res.status(400).json({
        message: `You already have ${existingCount} ticket(s) for this event. You can book at most ${remainingAllowed} more (max ${MAX_TICKETS_PER_USER_EVENT} per user).`,
      });
    }

    // Check available seats for requested quantity
    const availableSeats = Number(events[0].available_seats);
    if (availableSeats <= 0) {
      await transaction.rollback();
      return res.status(400).json({
        message: "No available seats",
      });
    }

    if (availableSeats < quantity) {
      await transaction.rollback();
      return res.status(400).json({
        message: `Only ${availableSeats} seat(s) remaining for this event.`,
      });
    }

    // Decrease available seats atomically by quantity
    await sequelize.query(
      `UPDATE events
       SET available_seats = available_seats - :quantity
       WHERE id = :event_id
       AND available_seats >= :quantity`,
      {
        replacements: { event_id, quantity },
        transaction,
      }
    );

    // Create each ticket with its own unique ticket_code and unique QR code
    const createdTickets = [];
    for (let i = 0; i < quantity; i++) {
      const ticket_code = "VIB-" + randomUUID();
      const ticket = await Ticket.create(
        {
          user_id,
          event_id,
          ticket_code,
          status: "booked",
        },
        { transaction }
      );
      const qr_code = await generateTicketQr(ticket.ticket_code);
      createdTickets.push({
        ...ticket.toJSON(),
        qr_code,
      });
    }

    await transaction.commit();

    return res.status(201).json({
      message: quantity === 1
        ? "Ticket booked successfully"
        : `${quantity} tickets booked successfully`,
      quantity,
      total_booked_for_event: existingCount + quantity,
      ticket: createdTickets[0],
      tickets: createdTickets,
    });
  } catch (error) {
    if (!transaction.finished) {
      await transaction.rollback();
    }

    console.error("CREATE TICKET ERROR:", error);

    return res.status(500).json({
      message: "Booking failed",
    });
  }
};

// ==========================================
// 2. GET MY TICKETS
// ==========================================

exports.getMyTickets = async (req, res) => {
  try {
    const user_id = Number(req.user?.id);
    if (!user_id) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const tickets = await sequelize.query(
      `SELECT
          t.*,
          e.title AS event_title,
          e.start_date,
          e.end_date,
          e.category,
          e.status AS event_status,
          v.name AS venue_name,
          v.location AS location
       FROM tickets t
       INNER JOIN events e ON t.event_id = e.id
       LEFT JOIN venues v ON e.venue_id = v.id
       WHERE t.user_id = :user_id
       ORDER BY t.booked_at DESC`,
      {
        replacements: { user_id },
        type: QueryTypes.SELECT,
      }
    );

    const ticketsWithQr = await Promise.all(
      tickets.map(async (t) => ({
        ...t,
        qr_code: await generateTicketQr(t.ticket_code),
      }))
    );

    return res.status(200).json(ticketsWithQr);
  } catch (error) {
    console.error("GET MY TICKETS ERROR:", error);

    return res.status(500).json({
      message: "Failed to retrieve tickets",
    });
  }
};

// ==========================================
// 3. GET TICKET BY ID
// ==========================================

exports.getTicketById = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "Invalid ticket id",
      });
    }

    const tickets = await sequelize.query(
      `SELECT
          t.*,
          e.title AS event_title,
          e.start_date,
          v.name AS venue_name,
          v.location AS location
       FROM tickets t
       INNER JOIN events e ON t.event_id = e.id
       LEFT JOIN venues v ON e.venue_id = v.id
       WHERE t.id = :id`,
      {
        replacements: { id },
        type: QueryTypes.SELECT,
      }
    );

    if (tickets.length === 0) {
      return res.status(404).json({
        message: "Ticket not found",
      });
    }

    const ticket = tickets[0];
    const isAdmin = req.user?.role === "admin";
    if (!isAdmin && Number(ticket.user_id) !== Number(req.user?.id)) {
      return res.status(403).json({
        message: "You are not authorized to view this ticket",
      });
    }

    const qr_code = await generateTicketQr(ticket.ticket_code);

    return res.status(200).json({
      ...ticket,
      qr_code,
    });
  } catch (error) {
    console.error("GET TICKET ERROR:", error);

    return res.status(500).json({
      message: "Failed to retrieve ticket",
    });
  }
};

// ==========================================
// 4. UPDATE TICKET
// ==========================================

exports.updateTicket = async (req, res) => {
  try {
    const { id } = req.params;
    const { ticket_code } = req.body;

    const ticket = await Ticket.findByPk(id);

    if (!ticket) {
      return res.status(404).json({
        message: "Ticket not found",
      });
    }

    const isAdmin = req.user?.role === "admin";
    if (!isAdmin && Number(ticket.user_id) !== Number(req.user?.id)) {
      return res.status(403).json({
        message: "You are not authorized to update this ticket",
      });
    }

    if (ticket.status === "cancelled") {
      return res.status(400).json({
        message: "Cannot update a cancelled ticket",
      });
    }

    if (!ticket_code || !ticket_code.trim()) {
      return res.status(400).json({
        message: "ticket_code is required",
      });
    }

    await ticket.update({
      ticket_code: ticket_code.trim(),
    });

    return res.status(200).json({
      message: "Ticket updated successfully",
      ticket,
    });
  } catch (error) {
    console.error("UPDATE TICKET ERROR:", error);

    return res.status(500).json({
      message: "Failed to update ticket",
    });
  }
};

// ==========================================
// 5. CANCEL TICKET
// ==========================================

exports.cancelTicket = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      await transaction.rollback();
      return res.status(400).json({
        message: "Invalid ticket id",
      });
    }

    // Lock ticket
    const ticket = await Ticket.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!ticket) {
      await transaction.rollback();
      return res.status(404).json({
        message: "Ticket not found",
      });
    }

    const isAdmin = req.user?.role === "admin";
    if (!isAdmin && Number(ticket.user_id) !== Number(req.user?.id)) {
      await transaction.rollback();
      return res.status(403).json({
        message: "You are not authorized to cancel this ticket",
      });
    }

    if (ticket.status === "cancelled") {
      await transaction.rollback();
      return res.status(400).json({
        message: "Ticket is already cancelled",
      });
    }

    // Lock event row before restoring seat
    await sequelize.query(
      `SELECT id FROM events WHERE id = :event_id FOR UPDATE`,
      {
        replacements: { event_id: ticket.event_id },
        type: QueryTypes.SELECT,
        transaction,
      }
    );

    // Change ticket status
    await ticket.update({ status: "cancelled" }, { transaction });

    // Return one seat to the event without exceeding capacity
    await sequelize.query(
      `UPDATE events
       SET available_seats = LEAST(capacity, available_seats + 1)
       WHERE id = :event_id`,
      {
        replacements: {
          event_id: ticket.event_id,
        },
        transaction,
      }
    );

    await transaction.commit();

    return res.status(200).json({
      message: "Ticket cancelled successfully",
      ticket,
    });
  } catch (error) {
    if (!transaction.finished) {
      await transaction.rollback();
    }

    console.error("CANCEL TICKET ERROR:", error);

    return res.status(500).json({
      message: "Failed to cancel ticket",
    });
  }
};

// ==========================================
// 6. DELETE TICKET
// ==========================================

exports.deleteTicket = async (req, res) => {
  const transaction = await sequelize.transaction();

  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      await transaction.rollback();
      return res.status(400).json({
        message: "Invalid ticket id",
      });
    }

    const ticket = await Ticket.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!ticket) {
      await transaction.rollback();
      return res.status(404).json({
        message: "Ticket not found",
      });
    }

    const isAdmin = req.user?.role === "admin";
    if (!isAdmin && Number(ticket.user_id) !== Number(req.user?.id)) {
      await transaction.rollback();
      return res.status(403).json({
        message: "You are not authorized to delete this ticket",
      });
    }

    // Return seat only if ticket is still booked
    if (ticket.status === "booked") {
      await sequelize.query(
        `SELECT id FROM events WHERE id = :event_id FOR UPDATE`,
        {
          replacements: { event_id: ticket.event_id },
          type: QueryTypes.SELECT,
          transaction,
        }
      );

      await sequelize.query(
        `UPDATE events
         SET available_seats = LEAST(capacity, available_seats + 1)
         WHERE id = :event_id`,
        {
          replacements: {
            event_id: ticket.event_id,
          },
          transaction,
        }
      );
    }

    await ticket.destroy({ transaction });

    await transaction.commit();

    return res.status(200).json({
      message: "Ticket deleted successfully",
    });
  } catch (error) {
    if (!transaction.finished) {
      await transaction.rollback();
    }

    console.error("DELETE TICKET ERROR:", error);

    return res.status(500).json({
      message: "Failed to delete ticket",
    });
  }
};

// ==========================================
// 7. VERIFY TICKET BY CODE
// ==========================================

exports.verifyTicket = async (req, res) => {
  try {
    const { code } = req.params;

    const tickets = await sequelize.query(
      `SELECT
          t.id,
          t.ticket_code,
          t.status,
          t.booked_at,
          e.title AS event_title,
          e.start_date
       FROM tickets t
       INNER JOIN events e ON t.event_id = e.id
       WHERE t.ticket_code = :code`,
      {
        replacements: { code },
        type: QueryTypes.SELECT,
      }
    );

    if (tickets.length === 0) {
      return res.status(404).json({
        valid: false,
        message: "Ticket not found",
      });
    }

    const ticket = tickets[0];

    const qr_code = await generateTicketQr(ticket.ticket_code);

    if (ticket.status !== "booked") {
      return res.status(200).json({
        valid: false,
        message: "Ticket cancelled",
        ticket: { ...ticket, qr_code },
      });
    }

    return res.status(200).json({
      valid: true,
      message: "Ticket is valid",
      ticket: { ...ticket, qr_code },
    });
  } catch (error) {
    console.error("VERIFY TICKET ERROR:", error);

    return res.status(500).json({
      valid: false,
      message: "Ticket verification failed",
    });
  }
};
