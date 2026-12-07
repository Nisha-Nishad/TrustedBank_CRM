const fs = require('fs');
const prisma = require('../config/db');
const { z } = require('zod');
const { encrypt, decrypt } = require('../utils/cryptoUtil');
const storageService = require('../services/storageService');
const { createNotification } = require('../services/notificationService');
const { moveToTrash } = require('../services/trashService');

// Masking helper for sensitive ID numbers (Aadhaar, PAN)
function maskDocumentNumber(docType, num) {
  if (!num) return '';
  const clean = String(num).trim();
  if (clean.length <= 4) return '****';
  // If PAN (10 chars, e.g. ABCDE1234F -> AB****34F)
  if (docType === 'PAN' && clean.length === 10) {
    return `${clean.slice(0, 2)}****${clean.slice(7)}`;
  }
  // If Aadhaar (12 chars -> XXXX-XXXX-1234)
  if (docType === 'AADHAAR' && clean.length >= 12) {
    return `XXXX-XXXX-${clean.slice(-4)}`;
  }
  // Default: show first 2 and last 4
  return `${clean.slice(0, 2)}****${clean.slice(-4)}`;
}

// Decrypts stored PII safely, masks it, and ensures raw/ciphertext never leaks in API output
function formatSafeDocument(doc) {
  let plainNumber = '';
  try {
    plainNumber = decrypt(doc.documentNumber);
  } catch {
    plainNumber = '****';
  }
  const maskedNumber = maskDocumentNumber(doc.documentType, plainNumber);
  return {
    ...doc,
    documentNumber: maskedNumber,
    maskedNumber,
    hasFile: Boolean(doc.fileUrl),
  };
}

// Recalculate customer's overall KYC status
async function recalculateCustomerKycStatus(customerId) {
  const docs = await prisma.kycDocument.findMany({
    where: { customerId },
  });

  if (docs.length === 0) {
    await prisma.customer.update({
      where: { id: customerId },
      data: { kycStatus: 'PENDING' },
    });
    return 'PENDING';
  }

  const hasRejected = docs.some((d) => d.status === 'REJECTED');
  if (hasRejected) {
    await prisma.customer.update({
      where: { id: customerId },
      data: { kycStatus: 'REJECTED' },
    });
    return 'REJECTED';
  }

  const allVerified = docs.length > 0 && docs.every((d) => d.status === 'VERIFIED');
  const newStatus = allVerified ? 'VERIFIED' : 'PENDING';

  await prisma.customer.update({
    where: { id: customerId },
    data: { kycStatus: newStatus },
  });

  return newStatus;
}

const addDocumentSchema = z.object({
  documentType: z.enum(['PAN', 'AADHAAR', 'PASSPORT', 'VOTER_ID', 'SALARY_SLIP', 'BANK_STATEMENT', 'ITR']),
  documentNumber: z.string().min(4, 'Document number must be at least 4 characters'),
  fileUrl: z.string().optional(),
});

// List documents for a customer
async function getCustomerDocuments(req, res, next) {
  try {
    const { customerId } = req.params;

    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
    });

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    if (req.user.role === 'SALES_REP' && customer.createdById !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: You can only view documents for your own customers' });
    }

    const documents = await prisma.kycDocument.findMany({
      where: { customerId },
      include: {
        verifiedBy: {
          select: { id: true, name: true, role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const maskedDocs = documents.map(formatSafeDocument);

    return res.json({
      customerId,
      overallKycStatus: customer.kycStatus,
      documents: maskedDocs,
    });
  } catch (err) {
    next(err);
  }
}

// Add a new KYC document (AES-256-GCM encrypted number + S3/R2 or local private storage)
async function addCustomerDocument(req, res, next) {
  try {
    const { customerId } = req.params;

    const parseResult = addDocumentSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation Error',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
    });

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    if (req.user.role === 'SALES_REP' && customer.createdById !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: You can only upload documents for your own customers' });
    }

    let storedFileKey = req.body.fileUrl || null;
    if (req.file) {
      const uploaded = await storageService.uploadFile({
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        folder: 'kyc',
      });
      storedFileKey = uploaded.fileKey;
    }

    // Encrypt sensitive document number at rest with AES-256-GCM
    const encryptedNumber = encrypt(parseResult.data.documentNumber.trim());

    const newDoc = await prisma.kycDocument.create({
      data: {
        customerId,
        documentType: parseResult.data.documentType,
        documentNumber: encryptedNumber,
        fileUrl: storedFileKey,
        status: 'PENDING',
      },
    });

    await recalculateCustomerKycStatus(customerId);

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'KYC_UPLOAD',
        entityType: 'KYC_DOCUMENT',
        entityId: newDoc.id,
        details: `Uploaded ${newDoc.documentType} document for customer ${customer.name}`,
      },
    });

    return res.status(201).json({
      message: 'KYC document registered successfully',
      document: formatSafeDocument(newDoc),
    });
  } catch (err) {
    next(err);
  }
}

// Generate short-lived (5-min) expiring signed download URL for private KYC document
async function getDocumentDownloadUrl(req, res, next) {
  try {
    const { id } = req.params;

    const document = await prisma.kycDocument.findUnique({
      where: { id },
      include: { customer: true },
    });

    if (!document) {
      return res.status(404).json({ error: 'KYC document not found' });
    }

    if (req.user.role === 'SALES_REP' && document.customer.createdById !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: You can only download documents for your own customers' });
    }

    if (!document.fileUrl) {
      return res.status(404).json({ error: 'No uploaded file attached to this KYC record' });
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const signed = storageService.getSignedDownloadUrl(document.fileUrl, baseUrl);

    return res.json({
      documentId: document.id,
      downloadUrl: signed.url,
      expiresInSeconds: signed.expiresIn,
      storageProvider: signed.provider,
    });
  } catch (err) {
    next(err);
  }
}

// Stream locally stored KYC file only when valid unexpired HMAC token is presented
async function serveSignedLocalFile(req, res, next) {
  try {
    const { token } = req.params;
    const verified = storageService.verifyLocalFileToken(token);

    if (!verified || !fs.existsSync(verified.absolutePath)) {
      return res.status(403).json({ error: 'Invalid or expired document download link' });
    }

    res.setHeader('Cache-Control', 'no-store, private');
    return res.sendFile(verified.absolutePath);
  } catch (err) {
    next(err);
  }
}

// Verify a KYC Document (Manager / Admin only)
async function verifyDocument(req, res, next) {
  try {
    const { id } = req.params;

    if (req.user.role === 'SALES_REP') {
      return res.status(403).json({ error: 'Forbidden: Only Managers or Admins can verify KYC documents' });
    }

    const document = await prisma.kycDocument.findUnique({
      where: { id },
      include: { customer: true },
    });

    if (!document) {
      return res.status(404).json({ error: 'KYC document not found' });
    }

    const updatedDoc = await prisma.kycDocument.update({
      where: { id },
      data: {
        status: 'VERIFIED',
        verifiedById: req.user.id,
        verifiedAt: new Date(),
        rejectionReason: null,
      },
      include: {
        verifiedBy: {
          select: { id: true, name: true, role: true },
        },
      },
    });

    const newOverallStatus = await recalculateCustomerKycStatus(document.customerId);

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'KYC_VERIFY',
        entityType: 'KYC_DOCUMENT',
        entityId: updatedDoc.id,
        details: `Verified ${document.documentType} for ${document.customer.name}. Overall KYC: ${newOverallStatus}`,
      },
    });

    if (document.customer.createdById && document.customer.createdById !== req.user.id) {
      await createNotification({
        userId: document.customer.createdById,
        title: 'KYC Document Verified',
        message: `${req.user.name} verified ${document.documentType} for ${document.customer.name}. Overall KYC: ${newOverallStatus}.`,
        type: 'KYC_VERIFIED',
        entityType: 'CUSTOMER',
        entityId: document.customerId,
      });
    }

    return res.json({
      message: 'Document verified successfully',
      document: formatSafeDocument(updatedDoc),
      overallKycStatus: newOverallStatus,
    });
  } catch (err) {
    next(err);
  }
}

// Reject a KYC Document (Manager / Admin only)
async function rejectDocument(req, res, next) {
  try {
    const { id } = req.params;
    const { rejectionReason } = req.body;

    if (req.user.role === 'SALES_REP') {
      return res.status(403).json({ error: 'Forbidden: Only Managers or Admins can reject KYC documents' });
    }

    if (!rejectionReason || rejectionReason.trim().length < 3) {
      return res.status(400).json({ error: 'Validation Error: rejectionReason is required' });
    }

    const document = await prisma.kycDocument.findUnique({
      where: { id },
      include: { customer: true },
    });

    if (!document) {
      return res.status(404).json({ error: 'KYC document not found' });
    }

    const updatedDoc = await prisma.kycDocument.update({
      where: { id },
      data: {
        status: 'REJECTED',
        verifiedById: req.user.id,
        verifiedAt: new Date(),
        rejectionReason: rejectionReason.trim(),
      },
      include: {
        verifiedBy: {
          select: { id: true, name: true, role: true },
        },
      },
    });

    const newOverallStatus = await recalculateCustomerKycStatus(document.customerId);

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'KYC_REJECT',
        entityType: 'KYC_DOCUMENT',
        entityId: updatedDoc.id,
        details: `Rejected ${document.documentType} for ${document.customer.name}: ${rejectionReason}`,
      },
    });

    if (document.customer.createdById && document.customer.createdById !== req.user.id) {
      await createNotification({
        userId: document.customer.createdById,
        title: 'KYC Document Rejected',
        message: `${req.user.name} rejected ${document.documentType} for ${document.customer.name}: ${rejectionReason}`,
        type: 'KYC_REJECTED',
        entityType: 'CUSTOMER',
        entityId: document.customerId,
      });
    }

    return res.json({
      message: 'Document marked as rejected',
      document: formatSafeDocument(updatedDoc),
      overallKycStatus: newOverallStatus,
    });
  } catch (err) {
    next(err);
  }
}

// Delete document record & stored file
async function deleteDocument(req, res, next) {
  try {
    const { id } = req.params;

    const document = await prisma.kycDocument.findUnique({
      where: { id },
      include: { customer: true },
    });

    if (!document) {
      return res.status(404).json({ error: 'KYC document not found' });
    }

    if (req.user.role === 'SALES_REP' && document.customer.createdById !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: Cannot delete documents of other users' });
    }

    // Archive KYC document into Dustbin (keep physical file until permanently deleted from Dustbin!)
    const { customer: docCustomer, ...rawDocRecord } = document;
    await moveToTrash({
      entityType: 'KYC_DOCUMENT',
      entityId: document.id,
      title: `${document.documentType} (${docCustomer?.name || 'Customer'})`,
      subtitle: `Status: ${document.status}`,
      record: rawDocRecord,
      deletedBy: req.user,
    });

    await prisma.kycDocument.delete({ where: { id } });
    const newOverallStatus = await recalculateCustomerKycStatus(document.customerId);

    return res.json({
      message: 'KYC document moved to Dustbin successfully',
      overallKycStatus: newOverallStatus,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getCustomerDocuments,
  addCustomerDocument,
  getDocumentDownloadUrl,
  serveSignedLocalFile,
  verifyDocument,
  rejectDocument,
  deleteDocument,
  maskDocumentNumber,
  recalculateCustomerKycStatus,
};
