const calculationService = require('./proses.service');

exports.calculate = async (req, res, next) => {
  try {
    const { period_id } = req.params; // atau req.body sesuai kecocokan routing Anda
    if (!period_id) {
      return res.status(400).json({ message: "Parameter period_id dibutuhkan." });
    }

    const result = await calculationService.calculate(period_id);
    return res.status(200).json({
      success: true,
      message: "Proses perhitungan SAW berhasil diselesaikan.",
      data: result
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

exports.getResults = async (req, res, next) => {
  try {
    const result = await calculationService.getResults(req.query);
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
