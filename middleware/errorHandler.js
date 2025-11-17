// Error handling middleware
const errorHandler = (error, req, res, next) => {
    console.error('Error occurred:', {
        message: error.message,
        stack: error.stack,
        url: req.url,
        method: req.method,
        timestamp: new Date().toISOString()
    });

    // Default error response
    let status = 500;
    let message = 'Internal Server Error';
    
    // Handle specific error types
    if (error.name === 'ValidationError') {
        status = 400;
        message = 'Validation Error: ' + error.message;
    } else if (error.code === 'ER_DUP_ENTRY') {
        status = 409;
        message = 'Duplicate entry: Resource already exists';
    } else if (error.code === 'ER_NO_REFERENCED_ROW_2') {
        status = 400;
        message = 'Invalid reference: Referenced resource does not exist';
    } else if (error.code === 'ECONNREFUSED') {
        status = 503;
        message = 'Database connection failed';
    } else if (error.message.includes('JWT') || error.message.includes('token')) {
        status = 401;
        message = 'Authentication failed';
    }

    // Send error response
    res.status(status).json({
        error: true,
        message: message,
        ...(process.env.NODE_ENV === 'development' && { 
            stack: error.stack,
            details: error 
        })
    });
};

module.exports = errorHandler;