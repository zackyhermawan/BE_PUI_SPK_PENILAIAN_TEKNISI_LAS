const router = require("express").Router();
const controller = require("./auth.controller");
const auth = require("../../middlewares/auth.middleware");

router.post("/register", controller.register);
router.post("/login", controller.login);
router.get("/profile", auth, controller.getProfile);
router.put("/change-password", auth, controller.changePassword);

module.exports = router;