const DEFAULT_LOCKED_DEMO_EMAILS = ['demo.rm@trustbank.in'];

function getProtectedDemoEmails() {
  const fromEnv = (process.env.DEMO_LOCKED_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_LOCKED_DEMO_EMAILS, ...fromEnv]);
}

function isProtectedDemoEmail(email) {
  if (!email) return false;
  return getProtectedDemoEmails().has(String(email).trim().toLowerCase());
}

module.exports = { isProtectedDemoEmail };
