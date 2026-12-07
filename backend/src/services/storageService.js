const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { logger } = require('../utils/logger');

const LOCAL_UPLOAD_ROOT = path.join(__dirname, '../../uploads');
const DEFAULT_SIGNED_EXPIRY = parseInt(process.env.SIGNED_URL_EXPIRES_SECONDS || '300', 10);

function getStorageProvider() {
  const configured = (process.env.STORAGE_PROVIDER || '').toLowerCase();
  const hasS3Config = Boolean(
    process.env.S3_BUCKET &&
      process.env.S3_ACCESS_KEY_ID &&
      process.env.S3_SECRET_ACCESS_KEY &&
      process.env.S3_ENDPOINT
  );
  if (configured === 's3' || (configured !== 'local' && hasS3Config)) {
    return 's3';
  }
  return 'local';
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function formatAmzDate(date = new Date()) {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function getSigningKey(secretKey, dateStamp, region, service = 's3') {
  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, 'aws4_request');
}

function buildS3Target(fileKey) {
  const endpoint = process.env.S3_ENDPOINT.replace(/\/+$/, '');
  const bucket = process.env.S3_BUCKET;
  const region = process.env.S3_REGION || 'auto';
  const parsed = new URL(endpoint);
  const cleanKey = fileKey.replace(/^\/+/, '');
  const canonicalUri = `/${bucket}/${cleanKey.split('/').map(encodeURIComponent).join('/')}`;
  return {
    endpoint,
    host: parsed.host,
    protocol: parsed.protocol,
    bucket,
    region,
    canonicalUri,
    fullUrl: `${parsed.protocol}//${parsed.host}${canonicalUri}`,
  };
}

/**
 * Generates an AWS Signature V4 pre-signed GET URL for private S3 / Cloudflare R2 buckets.
 */
function generateS3PresignedUrl(fileKey, expiresIn = DEFAULT_SIGNED_EXPIRY) {
  const target = buildS3Target(fileKey);
  const accessKey = process.env.S3_ACCESS_KEY_ID;
  const secretKey = process.env.S3_SECRET_ACCESS_KEY;
  const { amzDate, dateStamp } = formatAmzDate();
  const credentialScope = `${dateStamp}/${target.region}/s3/aws4_request`;

  const queryParams = new URLSearchParams({
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${accessKey}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expiresIn),
    'X-Amz-SignedHeaders': 'host',
  });
  queryParams.sort();
  const canonicalQuery = queryParams.toString();

  const canonicalRequest = [
    'GET',
    target.canonicalUri,
    canonicalQuery,
    `host:${target.host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(secretKey, dateStamp, target.region, 's3');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  return `${target.fullUrl}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

async function s3Request(method, fileKey, bodyBuffer = null, contentType = 'application/octet-stream') {
  const target = buildS3Target(fileKey);
  const accessKey = process.env.S3_ACCESS_KEY_ID;
  const secretKey = process.env.S3_SECRET_ACCESS_KEY;
  const { amzDate, dateStamp } = formatAmzDate();
  const credentialScope = `${dateStamp}/${target.region}/s3/aws4_request`;
  const payloadHash = sha256Hex(bodyBuffer || '');

  const headers = {
    host: target.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (method === 'PUT') {
    headers['content-type'] = contentType;
  }

  const sortedKeys = Object.keys(headers).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headers[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    method,
    target.canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = getSigningKey(secretKey, dateStamp, target.region, 's3');
  const signature = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');

  const fetchHeaders = {
    ...headers,
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  delete fetchHeaders.host;

  const res = await fetch(target.fullUrl, {
    method,
    headers: fetchHeaders,
    body: bodyBuffer || undefined,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`S3 ${method} failed (${res.status}): ${errText.slice(0, 200)}`);
  }
}

/**
 * Creates a short-lived HMAC-signed download token for local disk storage.
 */
function signLocalFileToken(fileKey, expiresIn = DEFAULT_SIGNED_EXPIRY) {
  const secret = process.env.ENCRYPTION_KEY || process.env.JWT_SECRET || 'trustbank_local_file_secret';
  const exp = Math.floor(Date.now() / 1000) + expiresIn;
  const payload = Buffer.from(JSON.stringify({ key: fileKey, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyLocalFileToken(token) {
  try {
    const [payload, sig] = String(token).split('.');
    if (!payload || !sig) return null;

    const secret = process.env.ENCRYPTION_KEY || process.env.JWT_SECRET || 'trustbank_local_file_secret';
    const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
      return null;
    }

    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded.key || !decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    // Prevent path traversal attacks
    const safeRelative = path.normalize(decoded.key).replace(/^(\.\.(\/|\\|$))+/, '');
    const absolutePath = path.resolve(LOCAL_UPLOAD_ROOT, safeRelative);
    if (!absolutePath.startsWith(path.resolve(LOCAL_UPLOAD_ROOT))) {
      return null;
    }

    return { key: safeRelative, absolutePath, exp: decoded.exp };
  } catch {
    return null;
  }
}

async function uploadFile({ buffer, originalName, mimeType, folder = 'kyc' }) {
  const ext = path.extname(originalName || '').toLowerCase() || '.bin';
  const safeName = `kyc_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  const fileKey = `${folder}/${safeName}`;
  const provider = getStorageProvider();

  if (provider === 's3') {
    await s3Request('PUT', fileKey, buffer, mimeType);
    logger.info('Uploaded KYC file to private S3/R2 bucket', { fileKey, mimeType });
    return { provider: 's3', fileKey };
  }

  const destDir = path.join(LOCAL_UPLOAD_ROOT, folder);
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  const destPath = path.join(destDir, safeName);
  fs.writeFileSync(destPath, buffer);
  return { provider: 'local', fileKey };
}

function getSignedDownloadUrl(fileKey, baseUrl = '', expiresIn = DEFAULT_SIGNED_EXPIRY) {
  if (!fileKey) return null;

  // Support external HTTPS URLs directly
  if (fileKey.startsWith('http://') || fileKey.startsWith('https://')) {
    return { url: fileKey, expiresIn, provider: 'external' };
  }

  const normalizedKey = fileKey.replace(/^\/+uploads\//, '').replace(/^\/+/, '');
  const provider = getStorageProvider();

  if (provider === 's3') {
    return {
      url: generateS3PresignedUrl(normalizedKey, expiresIn),
      expiresIn,
      provider: 's3',
    };
  }

  const token = signLocalFileToken(normalizedKey, expiresIn);
  const cleanBase = baseUrl ? baseUrl.replace(/\/+$/, '') : '';
  return {
    url: `${cleanBase}/kyc/files/${token}`,
    expiresIn,
    provider: 'local',
  };
}

async function deleteFile(fileKey) {
  if (!fileKey || fileKey.startsWith('http://') || fileKey.startsWith('https://')) return;
  const normalizedKey = fileKey.replace(/^\/+uploads\//, '').replace(/^\/+/, '');
  const provider = getStorageProvider();

  try {
    if (provider === 's3') {
      await s3Request('DELETE', normalizedKey);
      return;
    }

    const absolutePath = path.resolve(LOCAL_UPLOAD_ROOT, normalizedKey);
    if (absolutePath.startsWith(path.resolve(LOCAL_UPLOAD_ROOT)) && fs.existsSync(absolutePath)) {
      fs.unlinkSync(absolutePath);
    }
  } catch (err) {
    logger.warn('Could not delete stored file', { fileKey, error: err.message });
  }
}

module.exports = {
  getStorageProvider,
  uploadFile,
  getSignedDownloadUrl,
  deleteFile,
  verifyLocalFileToken,
};
