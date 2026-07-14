const router = require("express").Router();
const controller = require("./dashboard.controller");
const auth = require("../../middlewares/auth.middleware");

router.get("/", auth, controller.getDashboard);
router.get("/employee", auth, controller.getEmployeeDashboard);

module.exports = router;