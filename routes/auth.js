const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { validate, rules } = require('../middleware/validate');
const { generateToken, successResponse, errorResponse } = require('../utils/helpers');

// Register new user
router.post('/register', validate(rules.register), async (req, res) => {
    try {
        const { name, email, password, phone } = req.body;

        // Check if user already exists
        const existingUser = await User.findByEmail(email);
        if (existingUser) {
            return res.status(400).json(errorResponse('Email already registered'));
        }

        // Create user
        const userId = await User.create({
            name,
            email,
            password,
            role: 'customer',
            phone
        });

        // Generate token
        const token = generateToken(userId, 'customer');

        res.status(201).json(successResponse(
            { token, userId },
            'Registration successful'
        ));
    } catch (error) {
        res.status(500).json(errorResponse('Registration failed'));
    }
});

// Login user
router.post('/login', validate(rules.login), async (req, res) => {
    try {
        const { email, password } = req.body;

        // Find user
        const user = await User.findByEmail(email);
        if (!user) {
            return res.status(401).json(errorResponse('Invalid credentials'));
        }

        // Check password
        const isValidPassword = await User.comparePassword(password, user.password);
        if (!isValidPassword) {
            return res.status(401).json(errorResponse('Invalid credentials'));
        }

        // Generate token
        const token = generateToken(user.id, user.role);

        res.json(successResponse({
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                phone: user.phone
            }
        }, 'Login successful'));
    } catch (error) {
        res.status(500).json(errorResponse('Login failed'));
    }
});

// Get current user profile
router.get('/profile', require('../middleware/auth')(), async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json(errorResponse('User not found'));
        }

        res.json(successResponse({ user }));
    } catch (error) {
        res.status(500).json(errorResponse('Failed to get profile'));
    }
});

// Update profile
router.put('/profile', require('../middleware/auth')(), async (req, res) => {
    try {
        const updates = {};

        if (req.body.name) updates.name = req.body.name;
        if (req.body.phone) updates.phone = req.body.phone;
        if (req.body.password) updates.password = req.body.password;

        if (Object.keys(updates).length === 0) {
            return res.status(400).json(errorResponse('No updates provided'));
        }

        const updated = await User.update(req.user.id, updates);

        if (!updated) {
            return res.status(400).json(errorResponse('Update failed'));
        }

        const user = await User.findById(req.user.id);

        res.json(successResponse({ user }, 'Profile updated successfully'));
    } catch (error) {
        res.status(500).json(errorResponse('Update failed'));
    }
});

module.exports = router;