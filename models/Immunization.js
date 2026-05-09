const mongoose = require('mongoose');

const immunizationSchema = new mongoose.Schema({
  childId: { type: mongoose.Schema.Types.ObjectId, ref: 'Child', required: true },
  vaccineName: { type: String, required: true },
  dueDate: { type: Date, required: true },
  administeredDate: { type: Date },
  status: { type: String, enum: ['pending', 'completed', 'overdue'], default: 'pending' },
  notes: String,
  administeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
});

module.exports = mongoose.model('Immunization', immunizationSchema);