const express = require('express');
const router = express.Router();
const { getSequence, saveSequence, resetSequence } = require('../controllers/sequenceController');
const auth = require('../middleware/auth');

// Every role; who may touch whose sequence is checked in the controller.
router.use(auth);
router.get('/', getSequence);
router.put('/', saveSequence);
router.delete('/', resetSequence);

module.exports = router;
