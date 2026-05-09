const express = require('express');
const { authMiddleware, authorize } = require('../middleware/auth');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const Charge = require('../models/Charge');
const Message = require('../models/Message');
const Service = require('../models/Service');
const bcrypt = require('bcryptjs');
const router = express.Router();

// Get all users (admin)
router.get('/users', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    const users = await User.find().select('-password');
    res.json(users);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get a single user by ID (admin)
router.get('/user/:userId', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Get appointments for a specific user (admin)
router.get('/user/:userId/appointments', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    const appointments = await Appointment.find({ clientId: req.params.userId })
      .populate('providerId', 'email')
      .sort({ date: -1 });
    res.json(appointments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get payments for a specific user (admin)
router.get('/user/:userId/payments', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    const payments = await Payment.find({ clientId: req.params.userId })
      .sort({ createdAt: -1 });
    res.json(payments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get charges for a specific user (admin)
router.get('/user/:userId/charges', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    const charges = await Charge.find({ clientId: req.params.userId })
      .populate('serviceId')
      .sort({ date: -1 });
    res.json(charges);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all appointments (admin)
router.get('/all-appointments', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    const appointments = await Appointment.find()
      .populate('clientId', 'email')
      .populate('providerId', 'email')
      .sort({ date: -1 });
    res.json(appointments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all payments (admin)
router.get('/all-payments', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    const payments = await Payment.find()
      .populate('clientId', 'email')
      .sort({ createdAt: -1 });
    res.json(payments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all conversations grouped (admin)
router.get('/all-conversations', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    const messages = await Message.find()
      .populate('senderId', 'email')
      .populate('receiverId', 'email')
      .sort({ createdAt: -1 });
    
    const conversations = {};
    messages.forEach(msg => {
      const participants = [msg.senderId._id.toString(), msg.receiverId._id.toString()].sort();
      const key = participants.join('-');
      if (!conversations[key]) {
        conversations[key] = {
          participants: [msg.senderId, msg.receiverId],
          lastMessage: msg.message,
          lastMessageTime: msg.createdAt,
          unreadCount: msg.read ? 0 : 1
        };
      } else {
        if (msg.createdAt > conversations[key].lastMessageTime) {
          conversations[key].lastMessage = msg.message;
          conversations[key].lastMessageTime = msg.createdAt;
        }
        if (!msg.read) conversations[key].unreadCount++;
      }
    });
    res.json(Object.values(conversations));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get full conversation between two users (admin)
router.get('/conversation/:userId1/:userId2', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    const messages = await Message.find({
      $or: [
        { senderId: req.params.userId1, receiverId: req.params.userId2 },
        { senderId: req.params.userId2, receiverId: req.params.userId1 }
      ]
    }).populate('senderId receiverId', 'email').sort({ createdAt: 1 });
    res.json(messages);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});


// Create a new user (admin)
router.post('/users', authMiddleware, authorize('admin'), async (req, res) => {
  const { email, password, role, dueDate, babyBirthDate } = req.body;
  try {
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ error: 'User already exists' });
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({
      email,
      password: hashedPassword,
      role,
      dueDate,
      babyBirthDate
    });
    await user.save();
    res.status(201).json({ message: 'User created', userId: user._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete a user (admin)
router.delete('/users/:id', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);
    res.json({ message: 'User deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;