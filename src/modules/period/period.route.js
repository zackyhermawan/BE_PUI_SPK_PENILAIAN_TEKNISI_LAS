const router = require("express").Router();
const controller = require("./period.controller");
const auth = require("../../middlewares/auth.middleware");

router.get("/", auth, controller.getAll);
router.get("/list", auth, controller.getList);
router.get("/dropdown", auth, controller.getDropdown);
router.get("/employees/:periodId", auth, controller.getEmployeesByPeriod);
router.get("/:id", auth, controller.getById);
router.get("/detail/:id", auth, controller.getPeriodDetail);
router.post("/", auth, controller.store);
router.put("/:id", auth, controller.update);
router.delete("/:id", auth, controller.destroy);

module.exports = router;