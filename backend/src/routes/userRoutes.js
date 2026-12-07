const express = require('express');
const {
  listUsers,
  listRms,
  createUser,
  updateUser,
  deleteUser,
} = require('../controllers/userController');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticateToken);

// Active Relationship Managers list for dropdowns (Leads, Deals, Tickets)
router.get('/rms', listRms);

// Admin & Manager can view, create, and update/disable users
router.get('/', requireRole('ADMIN', 'MANAGER'), listUsers);
router.post('/', requireRole('ADMIN', 'MANAGER'), createUser);
router.put('/:id', requireRole('ADMIN', 'MANAGER'), updateUser);

// Only Admin can permanently delete users
router.delete('/:id', requireRole('ADMIN'), deleteUser);

module.exports = router;
