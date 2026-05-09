const mongoose = require('mongoose');

const childVisitSchema = new mongoose.Schema({
  childId: { type: mongoose.Schema.Types.ObjectId, ref: 'Child', required: true },
  date: { type: Date, default: Date.now },
  weight: { type: Number, required: true },
  notes: String,
  doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
});

module.exports = mongoose.model('ChildVisit', childVisitSchema);