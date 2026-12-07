const crypto = require('crypto');

const ALGORITHM = 'aes-256-gcm';
const PREFIX = 'enc:v1:';
const IV_LENGTH = 12;

let warnedWeakKey = false;

function getKey() {
  const rawSecret = process.env.ENCRYPTION_KEY || process.env.JWT_SECRET || 'trustbank_dev_fallback_key_2026';
  if (!process.env.ENCRYPTION_KEY && process.env.NODE_ENV === 'production' && !warnedWeakKey) {
    warnedWeakKey = true;
    console.warn('[SECURITY WARNING] ENCRYPTION_KEY env var is not explicitly set. Using derived fallback.');
  }
  return crypto.createHash('sha256').update(String(rawSecret)).digest();
}

function isEncrypted(value) {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

/**
 * Encrypts sensitive PII strings using AES-256-GCM authenticated encryption.
 * Output format: enc:v1:<ivHex>:<authTagHex>:<cipherHex>
 */
function encrypt(plaintext) {
  if (plaintext === null || plaintext === undefined || plaintext === '') return plaintext;
  const str = String(plaintext);
  if (isEncrypted(str)) return str;

  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts AES-256-GCM ciphertext. Transparently returns legacy plaintext values untouched.
 */
function decrypt(value) {
  if (value === null || value === undefined || value === '') return value;
  const str = String(value);
  if (!isEncrypted(str)) return str;

  const parts = str.slice(PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload');
  }

  const [ivHex, authTagHex, cipherHex] = parts;
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

module.exports = {
  encrypt,
  decrypt,
  isEncrypted,
  sha256,
};
