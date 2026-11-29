require('dotenv').config();

const express = require('express');
const cors = require('cors');

const { connectDB, sequelize } = require('./config/db');

// Load models and associations
require('./model/user');
require('./model/post');
require('./model/club');
require('./model/Event');

// Load routes
const authRoutes = require('./router/authRoutes');
const postRoutes = require('./router/postRoutes');
const clubRoutes = require('./router/clubRoutes');
const eventSearchRouter = require('./router/eventSearchRouter');

const app = express();

app.use(cors());
app.use(express.json());

// Home
app.get('/', (req, res) => {
    res.json({
        success: true,
        message: 'Welcome to Vibely API'
    });
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'Vibely API is running'
    });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/clubs', clubRoutes);
app.use('/api/events', eventSearchRouter);

const PORT = process.env.PORT || 3000;

const startServer = async () => {
    try {
        await connectDB();
        await sequelize.sync();

        console.log('Database synchronized successfully!');

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
    }
};

startServer();
