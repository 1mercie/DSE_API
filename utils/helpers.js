const jwt = require('jsonwebtoken');
const config = require('../config/env');

// Generate JWT token
const generateToken = (userId, role) => {
    return jwt.sign(
        { id: userId, role },
        config.jwt.secret,
        { expiresIn: config.jwt.expire }
    );
};

// Format response
const successResponse = (data, message = 'Success') => {
    return {
        success: true,
        message,
        data
    };
};

// Format error response
const errorResponse = (message, errors = null) => {
    return {
        success: false,
        message,
        errors
    };
};

// Pagination helper
const getPaginationParams = (query) => {
    const page = Math.max(parseInt(query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(query.limit) || 20, 1), 100);
    const offset = (page - 1) * limit;

    return { page, limit, offset };
};

// Format date for MySQL
const formatDate = (date) => {
    return new Date(date).toISOString().slice(0, 19).replace('T', ' ');
};

module.exports = {
    generateToken,
    successResponse,
    errorResponse,
    getPaginationParams,
    formatDate
};