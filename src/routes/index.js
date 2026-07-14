const router = require("express").Router();

router.use("/auth", require("../modules/auth/auth.route"));
router.use("/dashboard", require("../modules/dashboard/dashboard.route"));
router.use("/criterias", require("../modules/criteria/criteria.route"));
router.use("/employees", require("../modules/employee/employee.route"));
router.use("/rating-scales", require("../modules/ratingScale/rating.route"));
router.use("/periods", require("../modules/period/period.route"));
router.use("/employee-evaluations", require("../modules/evaluation/evaluation.route"));
router.use("/saw", require("../modules/proses/proses.route"));

module.exports = router;