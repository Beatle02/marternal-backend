// backend/scripts/seedServices.js
const mongoose = require('mongoose');
const Service = require('../models/Service');
require('dotenv').config();

mongoose.connect(process.env.MONGO_URI).then(async () => {
  // Clear existing services (optional – comment out if you want to keep old data)
  // await Service.deleteMany({});

  const services = [
    { name: 'Consultation', price: 500, category: 'consultation' },
    { name: 'Ultrasound Scan', price: 2000, category: 'test' },
    { name: 'Blood Test (Full)', price: 1000, category: 'test' },
    { name: 'Folic Acid (30 tablets)', price: 150, category: 'medication' },
    { name: 'Normal Delivery', price: 15000, category: 'delivery' },
    { name: 'C-Section', price: 35000, category: 'delivery' },
    { name: 'Newborn Immunization', price: 0, category: 'newborn' },
  ];

  await Service.insertMany(services);
  console.log('✅ Services seeded successfully!');
  process.exit(0);
}).catch(err => {
  console.error('❌ Seeding error:', err);
  process.exit(1);
});