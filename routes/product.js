const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const auth = require('../middleware/auth');
const { validate, rules } = require('../middleware/validate');
const { successResponse, errorResponse } = require('../utils/helpers');

// Public routes
// Get all products with search/filter
router.get('/', async (req, res) => {
    try {
        const filters = req.query;
        const result = await Product.search(filters);

        res.json(successResponse(result));
    } catch (error) {
        res.status(500).