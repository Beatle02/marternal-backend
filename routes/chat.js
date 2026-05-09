const express = require('express');
const { authMiddleware } = require('../middleware/auth');
const Message = require('../models/Message');
const router = express.Router();

// Get conversation between two users
router.get('/conversation/:userId', authMiddleware, async (req, res) => {
  const otherUserId = req.params.userId;
  const currentUserId = req.user.id;
  try {
    const messages = await Message.find({
      $or: [
        { senderId: currentUserId, receiverId: otherUserId },
        { senderId: otherUserId, receiverId: currentUserId }
      ]
    }).sort({ createdAt: 1 });
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Get list of contacts (message history + relevant users from appointments)
router.get('/contacts', authMiddleware, async (req, res) => {
  const currentUserId = req.user.id;
  try {
    // 1. Get contacts from existing messages
    const messageContacts = await Message.aggregate([
      {
        $match: {
          $or: [
            { senderId: currentUserId },
            { receiverId: currentUserId }
          ]
        }
      },
      {
        $group: {
          _id: {
            $cond: [
              { $eq: ["$senderId", currentUserId] },
              "$receiverId",
              "$senderId"
            ]
          }
        }
      },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
      { $unwind: '$user' },
      { $project: { _id: 1, email: '$user.email', role: '$user.role' } }
    ]);

    // 2. Get additional contacts from appointments
    let additionalContacts = [];
    const Appointment = require('../models/Appointment');
    if (req.user.role === 'client') {
      // Client: get providers (doctors/nurses) from their appointments
      const appointments = await Appointment.find({ clientId: currentUserId }).populate('providerId', 'email role');
      const providerMap = new Map();
      appointments.forEach(app => {
        if (app.providerId) {
          providerMap.set(app.providerId._id.toString(), {
            _id: app.providerId._id,
            email: app.providerId.email,
            role: app.providerId.role
          });
        }
      });
      additionalContacts = Array.from(providerMap.values());
    } else if (req.user.role === 'doctor' || req.user.role === 'nurse') {
      // Doctor/Nurse: get clients from their appointments
      const appointments = await Appointment.find({ providerId: currentUserId }).populate('clientId', 'email role');
      const clientMap = new Map();
      appointments.forEach(app => {
        if (app.clientId) {
          clientMap.set(app.clientId._id.toString(), {
            _id: app.clientId._id,
            email: app.clientId.email,
            role: app.clientId.role
          });
        }
      });
      additionalContacts = Array.from(clientMap.values());
    }

    // Combine and deduplicate
    const existingIds = new Set(messageContacts.map(c => c._id.toString()));
    const newContacts = additionalContacts.filter(c => !existingIds.has(c._id.toString()));
    const allContacts = [...messageContacts, ...newContacts];

    res.json(allContacts);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;