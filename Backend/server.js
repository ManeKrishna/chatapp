const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const Message = require('../models/Message');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

// MongoDB connection
const MONGODB_URI = process.env.MONGODB_URI;

mongoose.connect(MONGODB_URI)
  .then(() => console.log('MongoDB connected successfully'))
  .catch(err => console.log('MongoDB connection error:', err));

// API endpoint to get chat history
app.get('/api/messages', async (req, res) => {
  try {
    const messages = await Message.find()
      .sort({ timestamp: 1 })
      .limit(100);
    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

// Socket.io connection
io.on('connection', (socket) => {
  console.log('New user connected:', socket.id);

  // Send chat history to newly connected user
  Message.find()
    .sort({ timestamp: 1 })
    .limit(100)
    .then(messages => {
      socket.emit('chat_history', messages);
    });

  // Listen for new messages
  socket.on('send_message', async (data) => {
    try {
      // Save message to MongoDB
      const newMessage = new Message({
        username: data.username,
        message: data.message,
        timestamp: new Date()
      });

      const savedMessage = await newMessage.save();

      // Broadcast message to all connected clients
      io.emit('receive_message', {
        _id: savedMessage._id,
        username: savedMessage.username,
        message: savedMessage.message,
        timestamp: savedMessage.timestamp
      });
    } catch (error) {
      console.error('Error saving message:', error);
    }
  });

  // User joined notification
  socket.on('user_joined', (username) => {
    socket.broadcast.emit('user_notification', {
      message: `${username} joined the chat`,
      type: 'join'
    });
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});