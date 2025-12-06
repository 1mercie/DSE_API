const { validationResult } = require('express-validator');

const validate = (validations) => {
    return async (req, res, next) => {
        // Run all validations
        for (let validation of validations) {
            await validation.run(req);
        }

        const errors = validationResult(req);
        if (errors.isEmpty()) {
            return next();
        }

        // Format errors
        const formattedErrors = errors.array().map(err => ({
            field: err.path,
            message: err.msg
        }));

        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: formattedErrors
        });
    };
};

// Common validation rules
const rules = {
    register: [
        require('express-validator').body('name').notEmpty().trim().withMessage('Name is required'),
        require('express-validator').body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
        require('express-validator').body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
    ],

    login: [
        require('express-validator').body('email').isEmail().normalizeEmail(),
        require('express-validator').body('password').notEmpty()
    ],

    product: [
        require('express-validator').body('name').notEmpty().trim().withMessage('Product name is required'),
        require('express-validator').body('price').isFloat({ min: 0 }).withMessage('Price must be a positive number'),
        require('express-validator').body('category').notEmpty().trim().withMessage('Category is required'),
        require('express-validator').body('quantity').isInt({ min: 0 }).withMessage('Quantity must be 0 or greater')
    ],

    order: [
        require('express-validator').body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
        require('express-validator').body('deliveryAddress').optional().trim()
    ]
};

module.exports = { validate, rules };