const express = require('express');
const { authMiddleware, authorize } = require('../middleware/auth');
const Charge = require('../models/Charge');
const Service = require('../models/Service');
const router = express.Router();

// Get charges for a client (clients see own, doctors/nurses see any)
router.get('/client/:clientId', authMiddleware, async (req, res) => {
  const clientId = req.params.clientId;
  const requestingUserId = req.user.id.toString();
  const targetClientId = clientId.toString();

  if (req.user.role === 'client' && requestingUserId !== targetClientId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  try {
    const charges = await Charge.find({ clientId: targetClientId })
      .populate('serviceId')
      .sort({ date: -1 });
    res.json(charges);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Add a charge (doctor/nurse)
router.post('/', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  const { clientId, serviceId, quantity, notes, appointmentId } = req.body;
  try {
    const service = await Service.findById(serviceId);
    if (!service) return res.status(404).json({ error: 'Service not found' });
    const amount = service.price * (quantity || 1);
    const charge = new Charge({
      clientId,
      serviceId,
      quantity: quantity || 1,
      amount,
      notes,
      appointmentId,
      createdBy: req.user.id
    });
    await charge.save();
    res.status(201).json(charge);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all active services (for doctors/nurses)
router.get('/services', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    const services = await Service.find({ isActive: true });
    res.json(services);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;