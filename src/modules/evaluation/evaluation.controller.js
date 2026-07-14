const service = require('./evaluation.service');

exports.getAll = async (req, res, next) => {
  try {
    // Kita gabungkan query param untuk pencarian dan pagination
    const result = await service.getAll(req.query);
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

exports.getByPeriod = async (req, res, next) => {
  try {
    // Mengambil periodId dari path parameter (misal: /api/evaluation/period/:periodId)
    const { periodId } = req.params;

    if (!periodId) {
      return res.status(400).json({ message: "Parameter periodId diperlukan." });
    }

    const result = await service.getByPeriod(periodId);
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

exports.getByRanking = async (req, res, next) => {
  try {
    const result = await service.getByRanking();
    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (error) {
    next(error);
  }
};

exports.storeBatch = async (req, res, next) => {
  try {

    const result = await service.storeBatch(req.body);

    return res.status(200).json({
      success: true,
      ...result
    });

  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

exports.getNormalizationMatrix = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Panggil fungsi bisnis logik dari service
    const result = await service.getNormalizationMatrix(id);
    
    // Kembalikan response sukses ke frontend
    return res.status(200).json({
      success: true,
      message: "Berhasil mengambil data matriks normalisasi",
      data: result
    });
  } catch (error) {
    console.error("Error pada getNormalizationMatrix Controller:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Internal Server Error saat mengambil matriks normalisasi"
    });
  }
};

exports.getPeriodRankings = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Panggil fungsi bisnis logik dari service
    const result = await service.getResults(id);
    
    return res.status(200).json({
      success: true,
      message: "Berhasil mengambil data perankingan periode ini",
      data: result
    });
  } catch (error) {
    console.error("Error pada getPeriodRankings Controller:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Internal Server Error saat mengambil data ranking"
    });
  }
};
