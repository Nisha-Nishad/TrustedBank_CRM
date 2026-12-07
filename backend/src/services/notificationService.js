const prisma = require('../config/db');
const { logger } = require('../utils/logger');

async function createNotification({ userId, title, message, type = 'SYSTEM', entityType = null, entityId = null }) {
  if (!userId) return null;
  try {
    return await prisma.notification.create({
      data: {
        userId,
        title,
        message,
        type,
        entityType,
        entityId,
      },
    });
  } catch (err) {
    logger.warn('Failed to create notification', { userId, type, error: err.message });
    return null;
  }
}

async function notifyRoles(roles, payload, excludeUserId = null) {
  try {
    const users = await prisma.user.findMany({
      where: {
        role: { in: roles },
        isActive: true,
        ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
      },
      select: { id: true },
    });

    if (users.length === 0) return [];

    const created = await Promise.all(
      users.map((u) =>
        createNotification({
          userId: u.id,
          ...payload,
        })
      )
    );
    return created.filter(Boolean);
  } catch (err) {
    logger.warn('Failed to notify roles', { roles, error: err.message });
    return [];
  }
}

module.exports = {
  createNotification,
  notifyRoles,
};
