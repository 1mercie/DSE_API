const fs = require('fs');
const path = require('path');

const logDir = path.join(__dirname, '../logs');

// Create logs directory if it doesn't exist
if (!fs.existsSync(logDir)) {
    fs.mkdirSync(logDir, { recursive: true });
}

const logToFile = (level, message, data = null) => {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] ${level.toUpperCase()}: ${message}` +
        (data ? ` - ${JSON.stringify(data)}` : '');

    // Console output
    console.log(logMessage);

    // File output
    const logFile = path.join(logDir, `${new Date().toISOString().split('T')[0]}.log`);
    fs.appendFileSync(logFile, logMessage + '\n');
};

const logger = {
    info: (message, data) => logToFile('info', message, data),
    warn: (message, data) => logToFile('warn', message, data),
    error: (message, data) => logToFile('error', message, data),
    debug: (message, data) => logToFile('debug', message, data)
};

module.exports = logger;