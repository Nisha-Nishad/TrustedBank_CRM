const crypto = require('crypto');
const { logger } = require('./logger');

/**
 * Lightweight, zero-dependency Sentry-compatible error monitoring client.
 * Activates automatically when SENTRY_DSN is set in production environment variables.
 */
function parseSentryDsn(dsn) {
  try {
    const parsed = new URL(dsn);
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, '');
    const ingestUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`;
    return { publicKey, projectId, ingestUrl };
  } catch {
    return null;
  }
}

async function sendSentryEnvelope(payload) {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn || process.env.NODE_ENV === 'test') return false;

  const parsed = parseSentryDsn(dsn);
  if (!parsed) return false;

  const eventId = crypto.randomBytes(16).toString('hex');
  const envelopeHeader = JSON.stringify({
    event_id: eventId,
    sent_at: new Date().toISOString(),
    dsn,
  });
  const itemHeader = JSON.stringify({ type: 'event' });
  const eventBody = JSON.stringify({
    event_id: eventId,
    timestamp: Math.floor(Date.now() / 1000),
    platform: 'node',
    environment: process.env.NODE_ENV || 'development',
    server_name: 'trustbank-crm-backend',
    ...payload,
  });

  const body = `${envelopeHeader}\n${itemHeader}\n${eventBody}`;

  try {
    if (typeof fetch === 'function') {
      await fetch(parsed.ingestUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-sentry-envelope',
          'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=trustbank-crm/2.0`,
        },
        body,
      });
      return true;
    }
  } catch (err) {
    logger.warn('Failed to transmit Sentry error event', { error: err.message });
  }
  return false;
}

function captureException(err, context = {}) {
  logger.error(err?.message || 'Unhandled Exception', {
    stack: err?.stack,
    ...context,
  });

  if (process.env.SENTRY_DSN) {
    sendSentryEnvelope({
      level: 'error',
      exception: {
        values: [
          {
            type: err?.name || 'Error',
            value: err?.message || String(err),
          },
        ],
      },
      extra: context,
    }).catch(() => {});
  }
}

function captureMessage(message, level = 'info', context = {}) {
  logger[level === 'error' ? 'error' : level === 'warning' ? 'warn' : 'info'](message, context);
  if (process.env.SENTRY_DSN) {
    sendSentryEnvelope({
      level,
      message,
      extra: context,
    }).catch(() => {});
  }
}

function initProcessMonitoring() {
  if (process.env.NODE_ENV === 'test') return;

  process.on('unhandledRejection', (reason) => {
    const err = reason instanceof Error ? reason : new Error(String(reason));
    captureException(err, { mechanism: 'unhandledRejection' });
  });

  process.on('uncaughtException', (err) => {
    captureException(err, { mechanism: 'uncaughtException' });
  });

  if (process.env.SENTRY_DSN) {
    logger.info('Sentry error monitoring initialized');
  }
}

module.exports = {
  captureException,
  captureMessage,
  initProcessMonitoring,
};
