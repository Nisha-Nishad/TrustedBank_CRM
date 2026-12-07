const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../config/db');
const { moveToTrash } = require('../services/trashService');

const createUserSchema = z.object({
  name: z.string().min(2, 'Name must have at least 2 characters'),
  email: z.string().email('Invalid email address format'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['ADMIN', 'MANAGER', 'SALES_REP'], {
    errorMap: () => ({ message: 'Role must be ADMIN, MANAGER, or SALES_REP' }),
  }),
});

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  role: z.enum(['ADMIN', 'MANAGER', 'SALES_REP']).optional(),
  isActive: z.boolean().optional(),
});

async function listUsers(req, res, next) {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({ users });
  } catch (err) {
    next(err);
  }
}

async function listRms(req, res, next) {
  try {
    const rms = await prisma.user.findMany({
      where: {
        role: 'SALES_REP',
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
      orderBy: { name: 'asc' },
    });
    return res.json({ rms });
  } catch (err) {
    next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const parseResult = createUserSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation Error',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { name, email, password, role } = parseResult.data;

    // Manager cannot create ADMIN accounts
    if (req.user.role === 'MANAGER' && role === 'ADMIN') {
      return res.status(403).json({ error: 'Forbidden: Managers cannot create Admin accounts' });
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingUser) {
      return res.status(409).json({ error: 'User with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = await prisma.user.create({
      data: {
        name,
        email: email.toLowerCase(),
        passwordHash,
        role,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: 'CREATE',
        entityType: 'USER',
        entityId: newUser.id,
        details: `Created new user ${newUser.email} with role ${newUser.role}`,
      },
    });

    return res.status(201).json({ message: 'User created successfully', user: newUser });
  } catch (err) {
    next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const parseResult = updateUserSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation Error',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (id === req.user.id && parseResult.data.isActive === false) {
      return res.status(400).json({ error: 'Cannot disable your own active account' });
    }

    // Manager restrictions: cannot modify/disable Admin accounts or promote to Admin
    if (req.user.role === 'MANAGER') {
      if (user.role === 'ADMIN') {
        return res.status(403).json({ error: 'Forbidden: Managers cannot modify or disable Admin accounts' });
      }
      if (parseResult.data.role === 'ADMIN') {
        return res.status(403).json({ error: 'Forbidden: Managers cannot assign Admin role' });
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: parseResult.data,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        updatedAt: true,
      },
    });

    await prisma.activityLog.create({
      data: {
        userId: req.user.id,
        action: parseResult.data.role ? 'ROLE_CHANGE' : 'UPDATE',
        entityType: 'USER',
        entityId: updatedUser.id,
        details: `Updated user ${updatedUser.email}: ${JSON.stringify(parseResult.data)}`,
      },
    });

    return res.json({ message: 'User updated successfully', user: updatedUser });
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    const { id } = req.params;

    if (id === req.user.id) {
      return res.status(400).json({ error: 'Cannot delete your own admin account' });
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Archive snapshot in Dustbin & safely detach/reassign relations
    await prisma.$transaction(async (tx) => {
      await moveToTrash({
        entityType: 'USER',
        entityId: user.id,
        title: user.name,
        subtitle: `${user.email} (${user.role})`,
        record: user,
        deletedBy: req.user,
        tx,
      });

      await tx.lead.updateMany({ where: { assignedToId: id }, data: { assignedToId: null } });
      await tx.deal.updateMany({ where: { approvedById: id }, data: { approvedById: null } });
      await tx.kycDocument.updateMany({ where: { verifiedById: id }, data: { verifiedById: null } });
      await tx.ticket.updateMany({ where: { assignedToId: id }, data: { assignedToId: null } });
      await tx.ticket.updateMany({ where: { createdById: id }, data: { createdById: null } });

      await tx.customer.updateMany({ where: { createdById: id }, data: { createdById: req.user.id } });
      await tx.deal.updateMany({ where: { ownerId: id }, data: { ownerId: req.user.id } });
      await tx.task.updateMany({ where: { assignedToId: id }, data: { assignedToId: req.user.id } });
      await tx.note.updateMany({ where: { createdById: id }, data: { createdById: req.user.id } });
      await tx.activityLog.updateMany({ where: { userId: id }, data: { userId: req.user.id } });

      await tx.user.delete({ where: { id } });

      await tx.activityLog.create({
        data: {
          userId: req.user.id,
          action: 'DELETE',
          entityType: 'USER',
          entityId: id,
          details: `Moved user ${user.email} (${user.role}) to Dustbin`,
        },
      });
    });

    return res.json({ message: 'User moved to Dustbin successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listUsers,
  listRms,
  createUser,
  updateUser,
  deleteUser,
};
