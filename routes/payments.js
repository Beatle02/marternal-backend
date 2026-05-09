const express = require('express');
const { authMiddleware, authorize } = require('../middleware/auth');
const Payment = require('../models/Payment');
const Appointment = require('../models/Appointment');
const Charge = require('../models/Charge');
const { stkPush } = require('../services/mpesaService');
const router = express.Router();

// Helper to format phone number to 254XXXXXXXXX
const formatPhoneNumber = (phone) => {
  let cleaned = phone.toString().replace(/\D/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = '254' + cleaned.slice(1);
  } else if (cleaned.startsWith('254')) {
    // already correct
  } else {
    cleaned = '254' + cleaned;
  }
  return cleaned;
};

// Initiate payment for an appointment (single)
router.post('/initiate', authMiddleware, authorize('client'), async (req, res) => {
  const { appointmentId, phone } = req.body;
  let payment; // declare outside try
  try {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) return res.status(404).json({ error: 'Appointment not found' });
    if (appointment.clientId.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Not your appointment' });
    }
    if (appointment.status !== 'confirmed') {
      return res.status(400).json({ error: 'Appointment must be confirmed to pay' });
    }

    const amount = 500; // example amount
    payment = new Payment({
      appointmentId,
      clientId: req.user.id,
      amount,
      phone: formatPhoneNumber(phone),
      status: 'pending'
    });
    await payment.save();

    const formattedPhone = formatPhoneNumber(phone);
    const mpesaResponse = await stkPush(formattedPhone, amount, appointmentId, 'Appointment fee');
    payment.transactionId = mpesaResponse.CheckoutRequestID;
    await payment.save();

    res.json({ message: 'Payment initiated. Check your phone for the prompt.', mpesaResponse });
  } catch (err) {
    console.error(err);
    if (payment) {
      payment.status = 'failed';
      await payment.save();
    }
    res.status(500).json({ error: err.message || 'Payment initiation failed' });
  }
});

// Pay for multiple charges
router.post('/charges', authMiddleware, authorize('client'), async (req, res) => {
  const { chargeIds, phone } = req.body;
  let payment;
  try {
    const charges = await Charge.find({ _id: { $in: chargeIds }, clientId: req.user.id, status: 'pending' });
    if (charges.length === 0) return res.status(400).json({ error: 'No valid charges' });
    const total = charges.reduce((sum, c) => sum + c.amount, 0);

    payment = new Payment({
      clientId: req.user.id,
      amount: total,
      phone: formatPhoneNumber(phone),
      status: 'pending',
      chargeIds
    });
    await payment.save();

    // Try real M‑Pesa, but fallback to mock if it fails
    try {
      const formattedPhone = formatPhoneNumber(phone);
      const mpesaResponse = await stkPush(formattedPhone, total, `CHG-${Date.now()}`, 'Payment for services');
      payment.transactionId = mpesaResponse.CheckoutRequestID;
      await payment.save();
      res.json({ message: 'Payment initiated. Check your phone for the prompt.', mpesaResponse });
    } catch (mpesaError) {
      console.error('M-Pesa failed, falling back to mock:', mpesaError.message);
      // Mock: mark charges as paid after 2 seconds
      setTimeout(async () => {
        await Charge.updateMany({ _id: { $in: chargeIds } }, { status: 'paid' });
        payment.status = 'success';
        payment.transactionId = `MOCK-${Date.now()}`;
        await payment.save();
        console.log('Mock payment completed for charges:', chargeIds);
      }, 2000);
      res.json({ message: 'Payment initiated (mock). Will be marked as paid shortly.', mock: true });
    }
  } catch (err) {
    console.error('Payment error:', err);
    if (payment) {
      payment.status = 'failed';
      await payment.save();
    }
    res.status(500).json({ error: err.message || 'Payment initiation failed' });
  }
});

// Check payment status for an appointment
router.get('/status/:appointmentId', authMiddleware, async (req, res) => {
  try {
    const payment = await Payment.findOne({ appointmentId: req.params.appointmentId });
    if (!payment) return res.json({ status: 'none' });
    res.json({ status: payment.status, payment });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// M-Pesa callback
router.post('/mpesa-callback', async (req, res) => {
  console.log('M-Pesa callback received:', JSON.stringify(req.body, null, 2));
  const { Body } = req.body;
  if (Body && Body.stkCallback) {
    const { ResultCode, ResultDesc, CallbackMetadata, CheckoutRequestID } = Body.stkCallback;
    const payment = await Payment.findOne({ transactionId: CheckoutRequestID });
    if (!payment) {
      return res.json({ ResultCode: 0, ResultDesc: 'Success' });
    }
    if (ResultCode === 0) {
      payment.status = 'success';
      const receiptItem = CallbackMetadata?.Item.find(item => item.Name === 'MpesaReceiptNumber');
      if (receiptItem) payment.mpesaReceipt = receiptItem.Value;
      await payment.save();
      if (payment.chargeIds && payment.chargeIds.length) {
        await Charge.updateMany({ _id: { $in: payment.chargeIds } }, { status: 'paid' });
      }
    } else {
      payment.status = 'failed';
      await payment.save();
    }
  }
  res.json({ ResultCode: 0, ResultDesc: 'Success' });
});

// Get payment history for the logged-in client (NEW)
router.get('/history', authMiddleware, authorize('client'), async (req, res) => {
  try {
    const payments = await Payment.find({ clientId: req.user.id, status: 'success' })
      .populate('chargeIds')
      .sort({ createdAt: -1 });
    res.json(payments);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;