require("dotenv").config();

console.log("ENV CHECK:", process.env.MONGO_URI);

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const http = require('http');
const socketIo = require('socket.io');
const jwt = require('jsonwebtoken');
const Message = require('./models/Message');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/doctor', require('./routes/doctor'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/appointments', require('./routes/appointments'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/charges', require('./routes/charges'));
app.use('/api/symptoms', require('./routes/symptoms'));
app.use('/api/prescriptions', require('./routes/prescriptions'));
app.use('/api/chat', require('./routes/chat'));
app.use('/api/children', require('./routes/children'));

// MongoDB connection with auto-seed
mongoose.connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('MongoDB connected');

    const Service = require('./models/Service');
    const count = await Service.countDocuments();
    if (count === 0) {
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
      console.log('✅ Services seeded automatically');
    }
  })
  .catch(err => console.error('MongoDB connection error:', err));

app.get('/', (req, res) => {
  res.send('Maternal Health API is running');
});

// Create HTTP server and attach Socket.io
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"],
    credentials: true
  }
});

// Socket.io authentication middleware
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) {
    return next(new Error('Authentication error'));
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = decoded.id;
    socket.userRole = decoded.role;
    next();
  } catch (err) {
    next(new Error('Invalid token'));
  }
});

const onlineUsers = new Map();

io.on('connection', (socket) => {
  console.log('New client connected:', socket.userId);
  onlineUsers.set(socket.userId, socket.id);
  socket.join(socket.userId);

  socket.on('sendMessage', async (data) => {
    const { receiverId, message } = data;
    try {
      const newMessage = new Message({
        senderId: socket.userId,
        receiverId,
        message
      });
      await newMessage.save();

      const receiverSocketId = onlineUsers.get(receiverId);
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('receiveMessage', newMessage);
      }
      socket.emit('messageSent', newMessage);
    } catch (err) {
      console.error(err);
    }
  });

  socket.on('markRead', async (data) => {
    const { messageIds } = data;
    await Message.updateMany({ _id: { $in: messageIds } }, { read: true });
  });

  socket.on('disconnect', () => {
    onlineUsers.delete(socket.userId);
    console.log('Client disconnected:', socket.userId);
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});