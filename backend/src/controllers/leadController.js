const { z } = require('zod');
const prisma = require('../config/db');
const { createNotification } = require('../services/notificationService');
const { moveToTrash } = require('../services/trashService');

function normalizePhone(phone) {
  return String(phone || '').replace(/\D/g, '').slice(-10);
}

/**
 * Clean RFC-4180 CSV parser (handles quoted fields, embedded commas, CRLF/LF, UTF-8 BOM).
 */
function parseCsvText(csvText) {
  const clean = String(csvText || '').replace(/^\uFEFF/, '').trim();
  if (!clean) return [];

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const objects = [];

  for (let r = 1; r < rows.length; r++) {
    const values = rows[r];
    if (values.every((v) => !v)) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] || '';
    });
    objects.push({
      rowNumber: r + 1,
      name: obj.name || obj.fullname || obj.leadname || '',
      phone: obj.phone || obj.mobile || obj.phonenumber || '',
      email: obj.email || obj.emailaddress || '',
      source: (obj.source || obj.leadsource || 'WEBSITE').toUpperCase(),
      productInterest: obj.productinterest || obj.product || obj.interest || 'General Banking Inquiry',
      status: (obj.status || 'NEW').toUpperCase(),
      assignedRmEmail: obj.assignedrmemail || obj.rmemail || '',
    });
  }

  return objects;
}

const createLeadSchema = z.object({
  name: z.string().min(2, 'Name must have at least 2 characters'),
  phone: z.string().min(8, 'Phone number must have at least 8 digits'),
  email: z.string().email('Invalid email address format'),
  source: z.enum(['WEBSITE', 'BRANCH', 'REFERRAL', 'CALL']).default('WEBSITE'),
  productInterest: z.string().min(2, 'Product interest is required'),
  status: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'LOST', 'CONVERTED']).default('NEW'),
  assignedToId: z.string().optional().nullable(),
});

const updateLeadSchema = createLeadSchema.partial();

async function listLeads(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const { status, source, assignedToId, search } = req.query;

    const where = {};

    // Role-based data access rule:
    // Sales Rep sees only own assigned leads. Manager & Admin see all.
    if (req.user.role === 'SALES_REP') {
      where.assignedToId = req.user.id;
    } else if (assignedToId) {
      where.assignedToId = assignedToId;
    }

    if (status) {
      where.status = status.toUpperCase();
    }

    if (source) {
      where.source = source.toUpperCase();
    }

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
        { productInterest: { contains: search } },
      ];
    }

    const [total, leads] = await Promise.all([
      prisma.lead.count({ where }),
      prisma.lead.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          assignedTo: { select: { id: true, name: true, email: true, role: true } },
          customer: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

    return res.json({
      leads,
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getLeadById(req, res, next) {
  try {
    const { id } = req.params;

    const lead = await prisma.lead.findUnique({
      where: { id },
      include: {
        assignedTo: { select: { id: true, name: true, email: true, role: true } },
        customer: true,
        deals: true,
      },
    });

    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    // Role-based access check
    if (req.user.role === 'SALES_REP' && lead.assignedToId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: You can only view leads assigned to you' });
    }

    return res.json({ lead });
  } catch (err) {
    next(err);
  }
}

async function createLead(req, res, next) {
  try {
    const parseResult = createLeadSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation Error',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const data = { ...parseResult.data };

    // Normalize empty string assignedToId to null
    if (data.assignedToId === '') {
      data.assignedToId = null;
    }

    // Default assignedToId for Sales Rep to self if not provided
    if (req.user.role === 'SALES_REP' && !data.assignedToId) {
      data.assignedToId = req.user.id;
    }

    const newLead = await prisma.lead.create({
      data,
      include: {
        assignedTo: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'CREATE',
        entityType: 'LEAD',
        entityId: newLead.id,
        details: `Created lead ${newLead.name} (${newLead.productInterest})`,
      },
    });

    // Notify assigned RM if assigned by someone else
    if (newLead.assignedToId && newLead.assignedToId !== req.user.id) {
      await createNotification({
        userId: newLead.assignedToId,
        title: 'New Lead Assigned',
        message: `${req.user.name} assigned lead "${newLead.name}" (${newLead.productInterest}) to you.`,
        type: 'LEAD_ASSIGNED',
        entityType: 'LEAD',
        entityId: newLead.id,
      });
    }

    return res.status(201).json({ message: 'Lead created successfully', lead: newLead });
  } catch (err) {
    next(err);
  }
}

async function bulkImportLeads(req, res, next) {
  try {
    let rawRows = [];
    const defaultAssignedToId = req.body?.defaultAssignedToId || null;

    if (req.file) {
      const csvText = req.file.buffer.toString('utf8');
      rawRows = parseCsvText(csvText);
    } else if (Array.isArray(req.body?.leads)) {
      rawRows = req.body.leads.map((item, idx) => ({
        rowNumber: idx + 1,
        name: item.name || '',
        phone: item.phone || '',
        email: item.email || '',
        source: String(item.source || 'WEBSITE').toUpperCase(),
        productInterest: item.productInterest || 'General Banking Inquiry',
        status: String(item.status || 'NEW').toUpperCase(),
        assignedRmEmail: item.assignedRmEmail || '',
      }));
    } else if (typeof req.body?.csvText === 'string') {
      rawRows = parseCsvText(req.body.csvText);
    } else {
      return res.status(400).json({ error: 'Please upload a CSV file or provide a leads array' });
    }

    if (rawRows.length === 0) {
      return res.status(400).json({ error: 'CSV file is empty or missing valid data rows' });
    }

    if (rawRows.length > 500) {
      return res.status(400).json({ error: 'Maximum 500 leads can be imported per batch' });
    }

    // Load existing leads & active RMs for duplicate detection & RM mapping
    const [existingLeads, activeRms] = await Promise.all([
      prisma.lead.findMany({ select: { email: true, phone: true } }),
      prisma.user.findMany({
        where: { isActive: true },
        select: { id: true, email: true },
      }),
    ]);

    const seenEmails = new Set(existingLeads.map((l) => l.email.toLowerCase()));
    const seenPhones = new Set(existingLeads.map((l) => normalizePhone(l.phone)).filter(Boolean));
    const rmByEmail = new Map(activeRms.map((u) => [u.email.toLowerCase(), u.id]));

    const validSources = new Set(['WEBSITE', 'BRANCH', 'REFERRAL', 'CALL']);
    const validStatuses = new Set(['NEW', 'CONTACTED', 'QUALIFIED', 'LOST']);

    const toInsert = [];
    const skippedDuplicates = [];
    const rowErrors = [];

    for (const row of rawRows) {
      const emailLower = String(row.email || '').trim().toLowerCase();
      const phoneNorm = normalizePhone(row.phone);

      const candidate = {
        name: String(row.name || '').trim(),
        phone: String(row.phone || '').trim(),
        email: emailLower,
        source: validSources.has(row.source) ? row.source : 'WEBSITE',
        productInterest: String(row.productInterest || 'General Banking Inquiry').trim(),
        status: validStatuses.has(row.status) ? row.status : 'NEW',
      };

      const check = createLeadSchema.safeParse(candidate);
      if (!check.success) {
        rowErrors.push({
          rowNumber: row.rowNumber,
          name: candidate.name || '(blank)',
          reason: Object.values(check.error.flatten().fieldErrors).flat().join(', '),
        });
        continue;
      }

      if (seenEmails.has(emailLower) || (phoneNorm && seenPhones.has(phoneNorm))) {
        skippedDuplicates.push({
          rowNumber: row.rowNumber,
          name: candidate.name,
          email: emailLower,
          phone: candidate.phone,
          reason: seenEmails.has(emailLower) ? 'Duplicate email' : 'Duplicate phone number',
        });
        continue;
      }

      seenEmails.add(emailLower);
      if (phoneNorm) seenPhones.add(phoneNorm);

      let assignedToId = null;
      if (req.user.role === 'SALES_REP') {
        assignedToId = req.user.id;
      } else if (row.assignedRmEmail && rmByEmail.has(row.assignedRmEmail.toLowerCase())) {
        assignedToId = rmByEmail.get(row.assignedRmEmail.toLowerCase());
      } else if (defaultAssignedToId) {
        assignedToId = defaultAssignedToId;
      }

      toInsert.push({
        ...check.data,
        assignedToId,
      });
    }

    const importedLeads = [];
    if (toInsert.length > 0) {
      for (const leadData of toInsert) {
        const created = await prisma.lead.create({
          data: leadData,
          include: {
            assignedTo: { select: { id: true, name: true, email: true, role: true } },
          },
        });
        importedLeads.push(created);
      }

      await prisma.activityLog.create({
        data: {
          userId: req.user.id,
          action: 'BULK_IMPORT',
          entityType: 'LEAD',
          entityId: req.user.id,
          details: `Bulk imported ${importedLeads.length} leads (${skippedDuplicates.length} duplicates skipped, ${rowErrors.length} invalid rows)`,
        },
      });

      // Notify assigned RMs in batch
      const rmCounts = {};
      for (const l of importedLeads) {
        if (l.assignedToId && l.assignedToId !== req.user.id) {
          rmCounts[l.assignedToId] = (rmCounts[l.assignedToId] || 0) + 1;
        }
      }
      await Promise.all(
        Object.entries(rmCounts).map(([rmId, count]) =>
          createNotification({
            userId: rmId,
            title: `${count} New Bulk Leads Assigned`,
            message: `${req.user.name} imported and assigned ${count} new lead(s) to your queue.`,
            type: 'LEAD_ASSIGNED',
            entityType: 'LEAD',
          })
        )
      );
    }

    return res.status(201).json({
      message: `Bulk import completed: ${importedLeads.length} imported, ${skippedDuplicates.length} duplicates skipped, ${rowErrors.length} errors.`,
      importedCount: importedLeads.length,
      duplicateCount: skippedDuplicates.length,
      errorCount: rowErrors.length,
      importedLeads,
      skippedDuplicates,
      rowErrors,
    });
  } catch (err) {
    next(err);
  }
}

async function updateLead(req, res, next) {
  try {
    const { id } = req.params;
    const parseResult = updateLeadSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation Error',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const existingLead = await prisma.lead.findUnique({ where: { id } });
    if (!existingLead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    if (req.user.role === 'SALES_REP' && existingLead.assignedToId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: You can only modify your assigned leads' });
    }

    const updateData = { ...parseResult.data };
    if (updateData.assignedToId === '') {
      updateData.assignedToId = null;
    }

    const updatedLead = await prisma.lead.update({
      where: { id },
      data: updateData,
      include: {
        assignedTo: { select: { id: true, name: true, email: true, role: true } },
      },
    });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'UPDATE',
        entityType: 'LEAD',
        entityId: id,
        details: `Updated lead ${updatedLead.name}: ${JSON.stringify(parseResult.data)}`,
      },
    });

    return res.json({ message: 'Lead updated successfully', lead: updatedLead });
  } catch (err) {
    next(err);
  }
}

async function convertLead(req, res, next) {
  try {
    const { id } = req.params;

    const lead = await prisma.lead.findUnique({ where: { id } });
    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    if (req.user.role === 'SALES_REP' && lead.assignedToId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: You can only convert your assigned leads' });
    }

    if (lead.status === 'CONVERTED' || lead.customerId) {
      return res.status(400).json({ error: 'Lead is already converted to a customer' });
    }

    // Atomic transaction for conversion
    const result = await prisma.$transaction(async (tx) => {
      // 1. Create customer
      const customer = await tx.customer.create({
        data: {
          name: lead.name,
          phone: lead.phone,
          email: lead.email,
          type: 'INDIVIDUAL',
          createdById: lead.assignedToId || req.user.id,
        },
      });

      // 2. Update lead status & link to customer
      const updatedLead = await tx.lead.update({
        where: { id: lead.id },
        data: {
          status: 'CONVERTED',
          customerId: customer.id,
        },
      });

      // 3. Link any existing deals from this lead to the new customer
      await tx.deal.updateMany({
        where: { leadId: lead.id },
        data: { customerId: customer.id },
      });

      // 4. Log conversion activity
      await tx.activityLog.create({
        data: {
          userId: req.user.id,
          action: 'CONVERT',
          entityType: 'LEAD',
          entityId: lead.id,
          details: `Converted lead ${lead.name} to customer ${customer.name} (#${customer.id})`,
        },
      });

      return { customer, lead: updatedLead };
    });

    return res.json({
      message: 'Lead successfully converted to customer',
      customer: result.customer,
      lead: result.lead,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteLead(req, res, next) {
  try {
    const { id } = req.params;

    const lead = await prisma.lead.findUnique({ where: { id } });
    if (!lead) {
      return res.status(404).json({ error: 'Lead not found' });
    }

    if (req.user.role === 'SALES_REP' && lead.assignedToId !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden: You can only delete your assigned leads' });
    }

    await moveToTrash({
      entityType: 'LEAD',
      entityId: lead.id,
      title: lead.name,
      subtitle: `${lead.productInterest} • ${lead.phone}`,
      record: lead,
      deletedBy: req.user,
    });

    await prisma.task.deleteMany({ where: { relatedType: 'LEAD', relatedId: id } });
    await prisma.note.deleteMany({ where: { relatedType: 'LEAD', relatedId: id } });
    await prisma.deal.deleteMany({ where: { leadId: id } });
    await prisma.lead.delete({ where: { id } });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'DELETE',
        entityType: 'LEAD',
        entityId: id,
        details: `Moved lead ${lead.name} to Dustbin`,
      },
    });

    return res.json({ message: 'Lead moved to Dustbin successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listLeads,
  getLeadById,
  createLead,
  bulkImportLeads,
  updateLead,
  convertLead,
  deleteLead,
};
