const prisma = require('../config/db');

/**
 * Archives any deleted CRM record into the Dustbin (TrashItem vault)
 * with complete snapshot + who deleted it (ID, Name, Email, Role, Timestamp).
 */
async function moveToTrash({
  entityType,
  entityId,
  title,
  subtitle = null,
  record,
  deletedBy,
  tx = prisma,
}) {
  return tx.trashItem.create({
    data: {
      entityType,
      entityId: String(entityId),
      title: String(title || `${entityType} #${String(entityId).slice(0, 8)}`),
      subtitle: subtitle ? String(subtitle) : null,
      payload: JSON.stringify(record),
      deletedById: deletedBy?.id || null,
      deletedByName: deletedBy?.name || 'Unknown User',
      deletedByEmail: deletedBy?.email || null,
      deletedByRole: deletedBy?.role || 'UNKNOWN',
    },
  });
}

module.exports = {
  moveToTrash,
};
