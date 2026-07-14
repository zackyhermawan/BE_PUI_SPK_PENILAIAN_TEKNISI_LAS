const router = require("express").Router();
const controller = require("./rating.controller");
const auth = require("../../middlewares/auth.middleware");

router.get("/", auth, controller.getAll);
router.post("/", auth, controller.store);
router.put("/:id", auth, controller.update);
router.delete("/:id", auth, controller.destroy);

module.exports = router;
