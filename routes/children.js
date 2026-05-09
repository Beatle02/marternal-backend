const express = require('express');
const { authMiddleware, authorize } = require('../middleware/auth');
const Child = require('../models/Child');
const ChildVisit = require('../models/ChildVisit');
const Immunization = require('../models/Immunization');
const router = express.Router();

// Helper: Standard Kenyan immunization schedule (days after birth)
const getImmunizationSchedule = (birthDate) => {
  const vaccines = [
    { name: 'BCG', dueDays: 0 },
    { name: 'OPV 0', dueDays: 0 },
    { name: 'Hep B (Birth dose)', dueDays: 0 },
    { name: 'OPV 1', dueDays: 42 },
    { name: 'Penta 1', dueDays: 42 },
    { name: 'PCV 1', dueDays: 42 },
    { name: 'Rota 1', dueDays: 42 },
    { name: 'OPV 2', dueDays: 70 },
    { name: 'Penta 2', dueDays: 70 },
    { name: 'PCV 2', dueDays: 70 },
    { name: 'Rota 2', dueDays: 70 },
    { name: 'OPV 3', dueDays: 98 },
    { name: 'Penta 3', dueDays: 98 },
    { name: 'PCV 3', dueDays: 98 },
    { name: 'Measles 1', dueDays: 270 },
    { name: 'Yellow Fever', dueDays: 270 },
    { name: 'Measles 2', dueDays: 540 }
  ];
  return vaccines.map(v => ({
    vaccineName: v.name,
    dueDate: new Date(new Date(birthDate).setDate(new Date(birthDate).getDate() + v.dueDays)),
    status: 'pending'
  }));
};

// Client: Add child (and auto-create immunizations)
router.post('/', authMiddleware, authorize('client'), async (req, res) => {
  const { name, birthDate } = req.body;
  try {
    const existing = await Child.findOne({ clientId: req.user.id });
    if (existing) return res.status(400).json({ error: 'Child already exists' });
    const child = new Child({ clientId: req.user.id, name, birthDate });
    await child.save();
    const immunizations = getImmunizationSchedule(birthDate).map(v => ({
      ...v,
      childId: child._id
    }));
    await Immunization.insertMany(immunizations);
    res.status(201).json(child);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Client: Get their child data
router.get('/my-child', authMiddleware, authorize('client'), async (req, res) => {
  try {
    const child = await Child.findOne({ clientId: req.user.id });
    if (!child) return res.json(null);
    const visits = await ChildVisit.find({ childId: child._id }).sort({ date: -1 });
    const immunizations = await Immunization.find({ childId: child._id }).sort({ dueDate: 1 });
    res.json({ child, visits, immunizations });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Doctor: Get all children (for doctor to manage)
router.get('/all', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    const children = await Child.find().populate('clientId', 'email');
    res.json(children);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Doctor: Get details of a specific child (immunizations, visits)
router.get('/:childId', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    const child = await Child.findById(req.params.childId).populate('clientId', 'email');
    if (!child) return res.status(404).json({ error: 'Child not found' });
    const visits = await ChildVisit.find({ childId: child._id }).sort({ date: -1 });
    const immunizations = await Immunization.find({ childId: child._id }).sort({ dueDate: 1 });
    res.json({ child, visits, immunizations });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Doctor: Add a visit (weight and notes)
router.post('/visit', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  const { childId, weight, notes } = req.body;
  try {
    const visit = new ChildVisit({ childId, weight, notes, doctorId: req.user.id });
    await visit.save();
    res.status(201).json(visit);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Doctor: Mark immunization as administered
router.put('/immunization/:id', authMiddleware, authorize('doctor', 'nurse'), async (req, res) => {
  try {
    const immunization = await Immunization.findById(req.params.id);
    if (!immunization) return res.status(404).json({ error: 'Not found' });
    immunization.status = 'completed';
    immunization.administeredDate = new Date();
    immunization.administeredBy = req.user.id;
    await immunization.save();
    res.json(immunization);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Admin: Get all children (for overview)
router.get('/admin/all', authMiddleware, authorize('admin'), async (req, res) => {
  try {
    const children = await Child.find().populate('clientId', 'email');
    res.json(children);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;