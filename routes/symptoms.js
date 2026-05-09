const express = require('express');
const { authMiddleware, authorize } = require('../middleware/auth');
const Symptom = require('../models/Symptom');
const router = express.Router();

// Client: Log a symptom
router.post('/', authMiddleware, authorize('client'), async (req, res) => {
  const { symptom, severity, notes } = req.body;
  try {
    const newSymptom = new Symptom({
      clientId: req.user.id,
      symptom,
      severity,
      notes
    });
    await newSymptom.save();
    res.status(201).json(newSymptom);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Doctor: Get symptoms for their patients
router.get('/patients', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    const Appointment = require('../models/Appointment');
    const appointments = await Appointment.find({ providerId: req.user.id }).distinct('clientId');
    const symptoms = await Symptom.find({ clientId: { $in: appointments }, status: 'pending' })
      .populate('clientId', 'email')
      .sort({ date: -1 });
    res.json(symptoms);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Doctor: Mark symptom as reviewed
router.put('/:id/review', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    const symptom = await Symptom.findById(req.params.id);
    if (!symptom) return res.status(404).json({ error: 'Symptom not found' });
    symptom.status = 'reviewed';
    await symptom.save();
    res.json({ message: 'Symptom marked as reviewed' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});
router.get('/patient/:patientId', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    const symptoms = await Symptom.find({ clientId: req.params.patientId }).sort({ date: -1 });
    res.json(symptoms);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;