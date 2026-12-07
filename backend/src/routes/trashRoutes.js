const express = require('express');
const {
  listTrashItems,
  restoreTrashItem,
  permanentDeleteTrashItem,
  emptyTrash,
} = require('../controllers/trashController');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

// List deleted items (Admin & Manager see all; Sales RM sees own deleted items)
router.get('/', listTrashItems);

// Restore deleted item back into live CRM table
router.post('/:id/restore', restoreTrashItem);

// Permanent Delete & Empty Dustbin are restricted to ADMIN only
router.delete('/:id', requireRole('ADMIN'), permanentDeleteTrashItem);
router.delete('/', requireRole('ADMIN'), emptyTrash);

module.exports = router;
