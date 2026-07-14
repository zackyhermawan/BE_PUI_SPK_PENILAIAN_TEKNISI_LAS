const router = require('express').Router();
const prosesController = require('./proses.controller');

router.post('/calculate/:period_id', prosesController.calculate);
router.get('/results', prosesController.getResults);

module.exports = router;