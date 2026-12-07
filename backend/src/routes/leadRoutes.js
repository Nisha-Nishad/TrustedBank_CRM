const express = require('express');
const multer = require('multer');
const {
  listLeads,
  getLeadById,
  createLead,
  bulkImportLeads,
  updateLead,
  convertLead,
  deleteLead,
} = require('../controllers/leadController');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.use(authenticateToken);

router.get('/', listLeads);
router.post('/bulk-import', csvUpload.single('file'), bulkImportLeads);
router.get('/:id', getLeadById);
router.post('/', createLead);
router.put('/:id', updateLead);
router.post('/:id/convert', convertLead);
router.delete('/:id', deleteLead);

module.exports = router;
