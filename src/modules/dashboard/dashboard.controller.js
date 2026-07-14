const service = require('./dashboard.service');

exports.getDashboard = async (req, res, next) => {
  try {
    // Parameter filter period_id dikirim via query URL (contoh: /api/admin/dashboard?period_id=2)
    const result = await service.getDashboard(req.query);
    
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

exports.getEmployeeDashboard = async (req, res, next) => {
  try {
    // Asumsi req.user.id didapatkan dari middleware auth login Anda
    const userId = req.user?.id || req.params.userId; 
    
    if (!userId) {
      return res.status(400).json({ message: "User ID tidak valid atau tidak ditemukan." });
    }

    const result = await service.getEmployeeDashboard(userId);
    
    if (!result) {
      return res.status(404).json({ message: "Data karyawan tidak ditemukan." });
    }

    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};