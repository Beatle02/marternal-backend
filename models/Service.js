const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: String,
  price: { type: Number, required: true },
  category: {
    type: String,
    enum: ['consultation', 'test', 'medication', 'delivery', 'admission', 'newborn'],
    required: true
  },
  isActive: { type: Boolean, default: true }
});

module.exports = mongoose.model('Service', serviceSchema);