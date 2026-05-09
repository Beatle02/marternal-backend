const express = require('express');
const { authMiddleware, authorize } = require('../middleware/auth');
const User = require('../models/User');
const router = express.Router();

// Get all patients (for doctors/nurses)
router.get('/patients', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    // For now, return all clients. Later you can filter by assigned doctor.
    const patients = await User.find({ role: 'client' }).select('-password');
    res.json(patients);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;