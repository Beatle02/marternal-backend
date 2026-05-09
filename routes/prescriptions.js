const express = require('express');
const { authMiddleware, authorize } = require('../middleware/auth');
const Prescription = require('../models/Prescription');
const router = express.Router();

// Doctor: Create prescription or test order
router.post('/', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  const { clientId, type, item, instructions } = req.body;
  try {
    const prescription = new Prescription({
      clientId,
      doctorId: req.user.id,
      type,
      item,
      instructions
    });
    await prescription.save();
    res.status(201).json(prescription);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Client: Get their prescriptions/tests
router.get('/my', authMiddleware, authorize('client'), async (req, res) => {
  try {
    const prescriptions = await Prescription.find({ clientId: req.user.id })
      .populate('doctorId', 'email')
      .sort({ createdAt: -1 });
    res.json(prescriptions);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Doctor: Update status (e.g., test completed)
router.put('/:id/status', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  const { status } = req.body;
  try {
    const prescription = await Prescription.findById(req.params.id);
    if (!prescription) return res.status(404).json({ error: 'Not found' });
    prescription.status = status;
    await prescription.save();
    res.json(prescription);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});
router.get('/client/:clientId', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    const prescriptions = await Prescription.find({ clientId: req.params.clientId })
      .populate('doctorId', 'email')
      .sort({ createdAt: -1 });
    res.json(prescriptions);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;