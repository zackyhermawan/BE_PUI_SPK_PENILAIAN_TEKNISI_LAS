const router = require("express").Router();
const controller = require("./employee.controller");
const auth = require("../../middlewares/auth.middleware");

router.get("/", auth, controller.getAll);
router.get("/active", auth, controller.activeEmployees);
router.get("/profile", auth, controller.getProfile);
router.get("/history", auth, controller.getEmployeeHistory);
router.get("/:id", auth, controller.getById);
router.post("/", auth, controller.store);
router.put("/:id", auth, controller.update);
router.delete("/:id", auth, controller.destroy);

module.exports = router;