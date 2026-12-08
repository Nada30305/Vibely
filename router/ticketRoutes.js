
const express = require("express");
const router = express.Router();

const ticketController = require("../controller/ticketcontroller");
const verifyToken = require("../middelware/authMiddleware");

// All ticket routes require authentication
router.use(verifyToken);

router.get("/verify/:code", ticketController.verifyTicket);
router.post("/", ticketController.createTicket);
router.get("/my-tickets", ticketController.getMyTickets);
router.get("/:id", ticketController.getTicketById);
router.put("/:id", ticketController.updateTicket);
router.patch("/:id/cancel", ticketController.cancelTicket);
router.delete("/:id", ticketController.deleteTicket);

module.exports = router;
