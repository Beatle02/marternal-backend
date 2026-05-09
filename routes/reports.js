const express = require('express');
const { authMiddleware, authorize } = require('../middleware/auth');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const Charge = require('../models/Charge');
const Child = require('../models/Child');
const Immunization = require('../models/Immunization');
const ChildVisit = require('../models/ChildVisit');
const router = express.Router();

// Get client signups (admin only)
router.get('/signups', authMiddleware, authorize('admin'), async (req, res) => {
  const { startDate, endDate } = req.query;
  let match = { role: 'client' };
  if (startDate || endDate) {
    match.createdAt = {};
    if (startDate) match.createdAt.$gte = new Date(startDate);
    if (endDate) match.createdAt.$lte = new Date(endDate);
  }
  try {
    const stats = await User.aggregate([
      { $match: match },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]);
    res.json(stats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all appointments (admin) or provider's own appointments (doctor/nurse)
router.get('/appointments', authMiddleware, async (req, res) => {
  const { startDate, endDate } = req.query;
  let filter = {};
  if (startDate || endDate) {
    filter.date = {};
    if (startDate) filter.date.$gte = new Date(startDate);
    if (endDate) filter.date.$lte = new Date(endDate);
  }
  try {
    let appointments;
    if (req.user.role === 'admin') {
      appointments = await Appointment.find(filter)
        .populate('clientId', 'email')
        .populate('providerId', 'email')
        .sort({ date: -1 });
    } else if (['doctor', 'nurse'].includes(req.user.role)) {
      appointments = await Appointment.find({ providerId: req.user.id, ...filter })
        .populate('clientId', 'email')
        .sort({ date: -1 });
    } else {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.json(appointments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get provider activity (admin only)
router.get('/provider-activity', authMiddleware, authorize('admin'), async (req, res) => {
  const { startDate, endDate } = req.query;
  let match = {};
  if (startDate || endDate) {
    match.date = {};
    if (startDate) match.date.$gte = new Date(startDate);
    if (endDate) match.date.$lte = new Date(endDate);
  }
  try {
    const stats = await Appointment.aggregate([
      { $match: match },
      { $group: { _id: '$providerId', count: { $sum: 1 } } },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'provider' } },
      { $unwind: '$provider' },
      { $project: { providerEmail: '$provider.email', count: 1 } },
      { $sort: { count: -1 } }
    ]);
    res.json(stats);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all payments (admin only)
router.get('/payments', authMiddleware, authorize('admin'), async (req, res) => {
  const { startDate, endDate } = req.query;
  let filter = {};
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) filter.createdAt.$lte = new Date(endDate);
  }
  try {
    const payments = await Payment.find(filter)
      .populate('clientId', 'email')
      .sort({ createdAt: -1 });
    res.json(payments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all charges (admin only)
router.get('/charges', authMiddleware, authorize('admin'), async (req, res) => {
  const { startDate, endDate } = req.query;
  let filter = {};
  if (startDate || endDate) {
    filter.date = {};
    if (startDate) filter.date.$gte = new Date(startDate);
    if (endDate) filter.date.$lte = new Date(endDate);
  }
  try {
    const charges = await Charge.find(filter)
      .populate('clientId', 'email')
      .populate('serviceId', 'name price')
      .sort({ date: -1 });
    res.json(charges);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get my appointments (for non-admin users)
router.get('/my-appointments', authMiddleware, async (req, res) => {
  const { startDate, endDate } = req.query;
  let filter = {};
  if (req.user.role === 'client') {
    filter.clientId = req.user.id;
  } else if (['doctor', 'nurse'].includes(req.user.role)) {
    filter.providerId = req.user.id;
  } else {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (startDate || endDate) {
    filter.date = {};
    if (startDate) filter.date.$gte = new Date(startDate);
    if (endDate) filter.date.$lte = new Date(endDate);
  }
  try {
    const appointments = await Appointment.find(filter)
      .populate('clientId', 'email')
      .populate('providerId', 'email')
      .sort({ date: -1 });
    res.json(appointments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ==================== BABY REPORTS ====================

// Baby immunization report (PDF data)
router.get('/baby-immunizations/:childId', authMiddleware, async (req, res) => {
  try {
    const child = await Child.findById(req.params.childId);
    if (!child) return res.status(404).json({ error: 'Child not found' });
    // Allow client (owner) or doctor/nurse/admin
    if (req.user.role === 'client' && child.clientId.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const immunizations = await Immunization.find({ childId: child._id }).sort({ dueDate: 1 });
    res.json({ child, immunizations });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Baby growth data (weight over time)
router.get('/baby-growth/:childId', authMiddleware, async (req, res) => {
  try {
    const child = await Child.findById(req.params.childId);
    if (!child) return res.status(404).json({ error: 'Child not found' });
    if (req.user.role === 'client' && child.clientId.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const visits = await ChildVisit.find({ childId: child._id }).sort({ date: 1 });
    const growthData = visits.map(v => ({
      date: v.date.toISOString().split('T')[0],
      weight: v.weight
    }));
    res.json({ child, growthData });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;