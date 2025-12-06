const errorHandler = (err, req, res, next) => {
    console.error('❌ Error:', err);

    // Default error
    let statusCode = err.statusCode || 500;
    let message = err.message || 'Internal Server Error';

    // MySQL errors
    if (err.code === 'ER_DUP_ENTRY') {
        statusCode = 409;
        message = 'Duplicate entry found';
    }

    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
        statusCode = 404;
        message = 'Referenced record not found';
    }

    if (err.code === 'ER_BAD_FIELD_ERROR') {
        statusCode = 400;
        message = 'Invalid field in request';
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        statusCode = 401;
        message = 'Invalid token';
    }

    if (err.name === 'TokenExpiredError') {
        statusCode = 401;
        message = 'Token expired';
    }

    // Validation errors
    if (err.errors && Array.isArray(err.errors)) {
        statusCode = 400;
        message = 'Validation failed';
    }

    res.status(statusCode).json({
        success: false,
        message,
        error: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
};

module.exports = errorHandler;