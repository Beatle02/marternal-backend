const express = require('express');
const { authMiddleware, authorize } = require('../middleware/auth');
const Appointment = require('../models/Appointment');
const User = require('../models/User');
const Charge = require('../models/Charge');
const Service = require('../models/Service');
const router = express.Router();

// Get all doctors/nurses (for client)
router.get('/providers', authMiddleware, authorize('client'), async (req, res) => {
  try {
    const providers = await User.find({ role: { $in: ['doctor', 'nurse'] } }).select('-password');
    res.json(providers);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get client's appointments
router.get('/my-appointments', authMiddleware, authorize('client'), async (req, res) => {
  try {
    const appointments = await Appointment.find({ clientId: req.user.id })
      .populate('providerId', 'email role')
      .sort({ date: -1 });
    res.json(appointments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create a new appointment (client)
router.post('/', authMiddleware, authorize('client'), async (req, res) => {
  const { providerId, date, time, notes } = req.body;
  if (!providerId || !date || !time) {
    return res.status(400).json({ error: 'Provider, date, and time are required' });
  }
  try {
    const provider = await User.findOne({ _id: providerId, role: { $in: ['doctor', 'nurse'] } });
    if (!provider) {
      return res.status(404).json({ error: 'Provider not found' });
    }
    const appointment = new Appointment({
      clientId: req.user.id,
      providerId,
      date,
      time,
      notes: notes || ''
    });
    await appointment.save();
    res.status(201).json({ message: 'Appointment requested', appointment });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Cancel appointment (client)
router.put('/:id/cancel', authMiddleware, authorize('client'), async (req, res) => {
  try {
    const appointment = await Appointment.findOne({ _id: req.params.id, clientId: req.user.id });
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }
    appointment.status = 'cancelled';
    await appointment.save();
    res.json({ message: 'Appointment cancelled' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get provider's appointments (doctor/nurse)
router.get('/provider-appointments', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    const appointments = await Appointment.find({ providerId: req.user.id })
      .populate('clientId', 'email dueDate')
      .sort({ date: -1 });
    res.json(appointments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Doctor creates an appointment for a client
router.post('/doctor-create', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  const { clientId, date, time, notes } = req.body;
  if (!clientId || !date || !time) {
    return res.status(400).json({ error: 'Client, date, and time are required' });
  }
  try {
    const client = await User.findById(clientId);
    if (!client || client.role !== 'client') {
      return res.status(404).json({ error: 'Client not found' });
    }
    const appointment = new Appointment({
      clientId,
      providerId: req.user.id,
      date,
      time,
      notes: notes || '',
      status: 'pending'
    });
    await appointment.save();
    res.status(201).json({ message: 'Appointment created for client', appointment });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});
router.get('/client/:clientId', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    const appointments = await Appointment.find({ clientId: req.params.clientId })
      .populate('providerId', 'email')
      .sort({ date: -1 });
    res.json(appointments);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});
// Update appointment status (confirm/cancel) by provider – with auto‑charge on confirmation
router.put('/:id/status', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  const { status } = req.body;
  if (!['confirmed', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) return res.status(404).json({ error: 'Appointment not found' });
    if (appointment.providerId.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    appointment.status = status;
    await appointment.save();

    // If status changed to confirmed, add a charge for the consultation
    if (status === 'confirmed') {
      // Find or create a default consultation service
      let consultationService = await Service.findOne({ name: 'Consultation' });
      if (!consultationService) {
        consultationService = new Service({
          name: 'Consultation',
          price: 500,
          category: 'consultation',
          isActive: true
        });
        await consultationService.save();
      }

      // Check if a charge already exists for this appointment to avoid duplicates
      const existingCharge = await Charge.findOne({ appointmentId: appointment._id, serviceId: consultationService._id });
      if (!existingCharge) {
        const charge = new Charge({
          appointmentId: appointment._id,
          clientId: appointment.clientId,
          serviceId: consultationService._id,
          quantity: 1,
          amount: consultationService.price,
          status: 'pending',
          createdBy: req.user.id
        });
        await charge.save();
        console.log(`Auto-charge created for appointment ${appointment._id}`);
      }

    }
    res.json({ message: `Appointment ${status}`, appointment });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;