const crypto = require('crypto');

const LOG_LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };
const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'newpassword',
  'currentpassword',
  'token',
  'refreshtoken',
  'authorization',
  'cookie',
  'documentnumber',
  'pan',
  'aadhaar',
  'secret',
  'jwt_secret',
  'encryption_key',
]);

function getMinLevel() {
  if (process.env.NODE_ENV === 'test' && !process.env.LOG_LEVEL) {
    return LOG_LEVELS.silent;
  }
  const configured = (process.env.LOG_LEVEL || 'info').toLowerCase();
  return LOG_LEVELS[configured] ?? LOG_LEVELS.info;
}

function redactObject(obj, depth = 0) {
  if (depth > 4 || obj === null || obj === undefined) return obj;
  if (typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map((item) => redactObject(item, depth + 1));

  const clean = {};
  for (const [key, val] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      clean[key] = '[REDACTED]';
    } else if (val && typeof val === 'object') {
      clean[key] = redactObject(val, depth + 1);
    } else {
      clean[key] = val;
    }
  }
  return clean;
}

function writeLog(level, message, meta = {}) {
  if (LOG_LEVELS[level] < getMinLevel()) return;

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'trustbank-crm-api',
    message,
    ...redactObject(meta),
  };

  const line =
    process.env.NODE_ENV === 'production'
      ? JSON.stringify(entry)
      : `[${entry.timestamp}] ${level.toUpperCase()} ${entry.requestId ? `(${entry.requestId}) ` : ''}${message}${
          Object.keys(meta).length ? ` ${JSON.stringify(redactObject(meta))}` : ''
        }`;

  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

const logger = {
  debug: (msg, meta) => writeLog('debug', msg, meta),
  info: (msg, meta) => writeLog('info', msg, meta),
  warn: (msg, meta) => writeLog('warn', msg, meta),
  error: (msg, meta) => writeLog('error', msg, meta),
  redactObject,
};

/**
 * Express middleware: attaches a unique X-Request-Id header and logs every request with latency.
 */
function requestLogger(req, res, next) {
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level]('HTTP Request', {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      userId: req.user?.id || null,
      ip: req.ip,
    });
  });

  next();
}

module.exports = {
  logger,
  requestLogger,
};
