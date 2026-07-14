const router = require("express").Router();
const controller = require("./evaluation.controller");
const auth = require("../../middlewares/auth.middleware");

router.get("/", auth, controller.getAll);
router.get("/period/:periodId", auth, controller.getByPeriod);
router.get("/normalization/:id", auth, controller.getNormalizationMatrix);
router.get("/rankings/:id", auth, controller.getPeriodRankings);
router.post("/batch", auth, controller.storeBatch);
router.get("/leaderboard", auth, controller.getByRanking);

module.exports = router;