const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const { authenticateToken, requireRole } = require('../middleware/auth');
const kycController = require('../controllers/kycController');

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
      const err = new Error('Invalid file type. Only PDF, JPG, PNG, and WEBP KYC documents are permitted.');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

// Expiring HMAC-signed local file download endpoint (no static unauthenticated /uploads exposure)
router.get('/files/:token', kycController.serveSignedLocalFile);

// All other KYC routes require valid authentication
router.use(authenticateToken);

// Customer KYC Document Endpoints
router.get('/customers/:customerId/documents', kycController.getCustomerDocuments);
router.post('/customers/:customerId/documents', upload.single('file'), kycController.addCustomerDocument);
router.get('/documents/:id/download-url', kycController.getDocumentDownloadUrl);

// Verification Endpoints (Manager & Admin only)
router.patch('/documents/:id/verify', requireRole('ADMIN', 'MANAGER'), kycController.verifyDocument);
router.patch('/documents/:id/reject', requireRole('ADMIN', 'MANAGER'), kycController.rejectDocument);
router.delete('/documents/:id', kycController.deleteDocument);

module.exports = router;
