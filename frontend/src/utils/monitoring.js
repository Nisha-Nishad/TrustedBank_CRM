/**
 * Lightweight Frontend Sentry-compatible error reporter.
 * Activates automatically when VITE_SENTRY_DSN is provided.
 */
function parseDsn(dsn) {
  try {
    const u = new URL(dsn);
    const key = u.username;
    const projectId = u.pathname.replace(/^\/+/, '');
    return { key, ingestUrl: `${u.protocol}//${u.host}/api/${projectId}/envelope/` };
  } catch {
    return null;
  }
}

export function captureFrontendException(error, context = {}) {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) return;

  const parsed = parseDsn(dsn);
  if (!parsed) return;

  const eventId = Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const envelope = [
    JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify({
      event_id: eventId,
      timestamp: Math.floor(Date.now() / 1000),
      platform: 'javascript',
      environment: import.meta.env.MODE || 'production',
      level: 'error',
      exception: {
        values: [
          {
            type: error?.name || 'Error',
            value: error?.message || String(error),
          },
        ],
      },
      extra: {
        url: window.location.href,
        ...context,
      },
    }),
  ].join('\n');

  fetch(parsed.ingestUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.key}, sentry_client=trustbank-crm-web/2.0`,
    },
    body: envelope,
    keepalive: true,
  }).catch(() => {});
}

export function initFrontendMonitoring() {
  if (typeof window === 'undefined') return;

  window.addEventListener('error', (event) => {
    captureFrontendException(event.error || new Error(event.message), {
      mechanism: 'window.onerror',
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const err = event.reason instanceof Error ? event.reason : new Error(String(event.reason));
    captureFrontendException(err, { mechanism: 'unhandledrejection' });
  });
}
