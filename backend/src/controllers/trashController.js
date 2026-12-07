const prisma = require('../config/db');
const storageService = require('../services/storageService');
const { recalculateCustomerKycStatus } = require('./kycController');

async function ensureUserExists(userId, fallbackId) {
  if (!userId) return fallbackId;
  const exists = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  return exists ? userId : fallbackId;
}

async function listTrashItems(req, res, next) {
  try {
    const { entityType, search } = req.query;
    const where = {};

    // Admin & Manager see all deleted items; Sales RM sees only items they deleted
    if (req.user.role === 'SALES_REP') {
      where.deletedById = req.user.id;
    }

    if (entityType && entityType !== 'ALL') {
      where.entityType = entityType.toUpperCase();
    }

    if (search) {
      where.OR = [
        { title: { contains: search } },
        { subtitle: { contains: search } },
        { deletedByName: { contains: search } },
        { entityType: { contains: search.toUpperCase() } },
      ];
    }

    const items = await prisma.trashItem.findMany({
      where,
      orderBy: { deletedAt: 'desc' },
      include: {
        deletedBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    // Safe parsed preview (never expose passwordHash or raw encrypted documentNumber)
    const formatted = items.map((item) => {
      let safePreview = {};
      try {
        const parsed = JSON.parse(item.payload);
        const { passwordHash, documentNumber, ...rest } = parsed;
        safePreview = rest;
      } catch {
        safePreview = {};
      }
      return {
        id: item.id,
        entityType: item.entityType,
        entityId: item.entityId,
        title: item.title,
        subtitle: item.subtitle,
        deletedById: item.deletedById,
        deletedByName: item.deletedBy?.name || item.deletedByName,
        deletedByEmail: item.deletedBy?.email || item.deletedByEmail,
        deletedByRole: item.deletedBy?.role || item.deletedByRole,
        deletedAt: item.deletedAt,
        preview: safePreview,
      };
    });

    return res.json({
      items: formatted,
      total: formatted.length,
    });
  } catch (err) {
    next(err);
  }
}

async function restoreTrashItem(req, res, next) {
  try {
    const { id } = req.params;

    const item = await prisma.trashItem.findUnique({ where: { id } });
    if (!item) {
      return res.status(404).json({ error: 'Trash item not found in Dustbin' });
    }

    if (req.user.role === 'SALES_REP' && item.deletedById !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: You can only restore items you deleted' });
    }

    const data = JSON.parse(item.payload);
    let restoredRecord = null;

    switch (item.entityType) {
      case 'USER': {
        const existingEmail = await prisma.user.findUnique({ where: { email: data.email } });
        if (existingEmail) {
          return res.status(409).json({
            error: `Cannot restore user: email "${data.email}" is already in use by an active user.`,
          });
        }
        restoredRecord = await prisma.user.create({
          data: {
            id: data.id,
            name: data.name,
            email: data.email,
            passwordHash: data.passwordHash,
            role: data.role,
            isActive: data.isActive ?? true,
          },
          select: { id: true, name: true, email: true, role: true, isActive: true },
        });
        break;
      }

      case 'CUSTOMER': {
        const createdById = await ensureUserExists(data.createdById, req.user.id);
        restoredRecord = await prisma.customer.create({
          data: {
            id: data.id,
            name: data.name,
            phone: data.phone,
            email: data.email,
            address: data.address || null,
            city: data.city || null,
            type: data.type || 'INDIVIDUAL',
            kycStatus: data.kycStatus || 'PENDING',
            cibilScore: data.cibilScore ?? 750,
            monthlyIncome: data.monthlyIncome ?? null,
            createdById,
          },
        });
        break;
      }

      case 'LEAD': {
        const assignedToId = data.assignedToId
          ? await ensureUserExists(data.assignedToId, null)
          : null;
        let customerId = null;
        if (data.customerId) {
          const cust = await prisma.customer.findUnique({ where: { id: data.customerId } });
          if (cust) customerId = cust.id;
        }
        restoredRecord = await prisma.lead.create({
          data: {
            id: data.id,
            name: data.name,
            phone: data.phone,
            email: data.email,
            source: data.source || 'WEBSITE',
            productInterest: data.productInterest || 'General Banking Inquiry',
            status: data.status || 'NEW',
            assignedToId,
            customerId,
          },
        });
        break;
      }

      case 'DEAL': {
        const ownerId = await ensureUserExists(data.ownerId, req.user.id);
        const approvedById = data.approvedById
          ? await ensureUserExists(data.approvedById, null)
          : null;
        let customerId = null;
        if (data.customerId) {
          const cust = await prisma.customer.findUnique({ where: { id: data.customerId } });
          if (cust) customerId = cust.id;
        }
        let leadId = null;
        if (data.leadId) {
          const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
          if (lead) leadId = lead.id;
        }
        restoredRecord = await prisma.deal.create({
          data: {
            id: data.id,
            leadId,
            customerId,
            title: data.title,
            amount: Number(data.amount || 0),
            stage: data.stage || 'NEW',
            ownerId,
            loanType: data.loanType || 'PERSONAL_LOAN',
            tenureMonths: data.tenureMonths ?? 36,
            interestRate: data.interestRate ?? 10.5,
            monthlyIncome: data.monthlyIncome ?? null,
            eligibilityStatus: data.eligibilityStatus || 'PENDING',
            eligibilityNotes: data.eligibilityNotes || null,
            approvalStatus: data.approvalStatus || 'DRAFT',
            submittedAt: data.submittedAt ? new Date(data.submittedAt) : null,
            approvedById,
            approvedAt: data.approvedAt ? new Date(data.approvedAt) : null,
            approvalNotes: data.approvalNotes || null,
            rejectionReason: data.rejectionReason || null,
            closedAt: data.closedAt ? new Date(data.closedAt) : null,
          },
        });
        break;
      }

      case 'TASK': {
        const assignedToId = await ensureUserExists(data.assignedToId, req.user.id);
        restoredRecord = await prisma.task.create({
          data: {
            id: data.id,
            title: data.title,
            type: data.type || 'FOLLOW_UP',
            dueDate: data.dueDate ? new Date(data.dueDate) : new Date(),
            status: data.status || 'PENDING',
            relatedType: data.relatedType || 'CUSTOMER',
            relatedId: data.relatedId || 'general',
            assignedToId,
          },
        });
        break;
      }

      case 'TICKET': {
        const cust = await prisma.customer.findUnique({ where: { id: data.customerId } });
        if (!cust) {
          return res.status(400).json({
            error: 'Cannot restore ticket because its parent customer is deleted. Please restore the customer first.',
          });
        }
        const assignedToId = data.assignedToId
          ? await ensureUserExists(data.assignedToId, null)
          : null;
        const createdById = data.createdById
          ? await ensureUserExists(data.createdById, null)
          : null;
        restoredRecord = await prisma.ticket.create({
          data: {
            id: data.id,
            ticketNumber: data.ticketNumber,
            title: data.title,
            description: data.description,
            category: data.category || 'GENERAL',
            priority: data.priority || 'MEDIUM',
            status: data.status || 'OPEN',
            customerId: cust.id,
            assignedToId,
            createdById,
            dueDate: data.dueDate ? new Date(data.dueDate) : null,
            resolvedAt: data.resolvedAt ? new Date(data.resolvedAt) : null,
            resolutionNotes: data.resolutionNotes || null,
          },
        });
        break;
      }

      case 'NOTE': {
        const createdById = await ensureUserExists(data.createdById, req.user.id);
        restoredRecord = await prisma.note.create({
          data: {
            id: data.id,
            content: data.content,
            relatedType: data.relatedType || 'CUSTOMER',
            relatedId: data.relatedId || 'general',
            createdById,
          },
        });
        break;
      }

      case 'KYC_DOCUMENT': {
        const cust = await prisma.customer.findUnique({ where: { id: data.customerId } });
        if (!cust) {
          return res.status(400).json({
            error: 'Cannot restore KYC document because its parent customer is deleted. Please restore the customer first.',
          });
        }
        const verifiedById = data.verifiedById
          ? await ensureUserExists(data.verifiedById, null)
          : null;
        restoredRecord = await prisma.kycDocument.create({
          data: {
            id: data.id,
            customerId: cust.id,
            documentType: data.documentType,
            documentNumber: data.documentNumber,
            fileUrl: data.fileUrl || null,
            status: data.status || 'PENDING',
            verifiedById,
            verifiedAt: data.verifiedAt ? new Date(data.verifiedAt) : null,
            rejectionReason: data.rejectionReason || null,
          },
        });
        await recalculateCustomerKycStatus(cust.id);
        break;
      }

      default:
        return res.status(400).json({ error: `Unsupported entity type: ${item.entityType}` });
    }

    await prisma.trashItem.delete({ where: { id: item.id } });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'TRASH_RESTORE',
        entityType: item.entityType,
        entityId: item.entityId,
        details: `Restored ${item.entityType} "${item.title}" from Dustbin`,
      },
    });

    return res.json({
      message: `${item.entityType} "${item.title}" restored successfully!`,
      entityType: item.entityType,
      restored: restoredRecord,
    });
  } catch (err) {
    next(err);
  }
}

async function permanentDeleteTrashItem(req, res, next) {
  try {
    const { id } = req.params;

    const item = await prisma.trashItem.findUnique({ where: { id } });
    if (!item) {
      return res.status(404).json({ error: 'Trash item not found in Dustbin' });
    }

    // If a KYC document had an uploaded file, permanently erase the file now
    if (item.entityType === 'KYC_DOCUMENT') {
      try {
        const parsed = JSON.parse(item.payload);
        if (parsed.fileUrl) {
          await storageService.deleteFile(parsed.fileUrl);
        }
      } catch {
        // ignore parse errors
      }
    }

    await prisma.trashItem.delete({ where: { id } });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'PERMANENT_DELETE',
        entityType: item.entityType,
        entityId: item.entityId,
        details: `Permanently purged ${item.entityType} "${item.title}" from Dustbin (originally deleted by ${item.deletedByName})`,
      },
    });

    return res.json({
      message: `"${item.title}" permanently deleted from Dustbin`,
    });
  } catch (err) {
    next(err);
  }
}

async function emptyTrash(req, res, next) {
  try {
    const allItems = await prisma.trashItem.findMany();

    // Clean up any attached KYC document files before purging
    for (const item of allItems) {
      if (item.entityType === 'KYC_DOCUMENT') {
        try {
          const parsed = JSON.parse(item.payload);
          if (parsed.fileUrl) {
            await storageService.deleteFile(parsed.fileUrl);
          }
        } catch {
          // ignore
        }
      }
    }

    const result = await prisma.trashItem.deleteMany();

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'EMPTY_DUSTBIN',
        entityType: 'TRASH',
        entityId: req.user.id,
        details: `Permanently emptied Dustbin (${result.count} records purged)`,
      },
    });

    return res.json({
      message: `Dustbin emptied permanently (${result.count} item(s) purged)`,
      purgedCount: result.count,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listTrashItems,
  restoreTrashItem,
  permanentDeleteTrashItem,
  emptyTrash,
};
