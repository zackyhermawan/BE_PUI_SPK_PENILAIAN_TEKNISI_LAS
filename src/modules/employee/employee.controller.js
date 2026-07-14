const service = require("./employee.service");

exports.getAll = async (req, res) => {
  try {
    const filters = req.query;
    const data = await service.getAll(filters);
    res.json({ success: true, data });
    } catch (err) {
    res.status(500).json({ success: false, message: err.message });
    }
};

exports.getById = async (req, res) => {
  try {
    const data = await service.getById(req.params.id);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const result = await service.getProfile(req.user);
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

exports.store = async (req, res, next) => {
  try {
    const result = await service.store(req.body);
    return res.status(201).json(result);
  } catch (error) {
    return res.status(500).json({
      message: 'Gagal menambahkan karyawan',
      error: error.message,
    });
  }
};

exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await service.update(id, req.body);
    return res.status(200).json(result);
  } catch (error) {
    return res.status(500).json({
      message: 'Gagal mengubah data karyawan',
      error: error.message,
    });
  }
};

exports.destroy = async (req, res, next) => {
  try {
    const { id } = req.params;
    await service.destroy(id);
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

exports.activeEmployees = async (req, res, next) => {
  try {
    const { period_id } = req.query;
    const result = await service.activeEmployees(period_id);
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

exports.getEmployeeHistory = async (req, res, next) => {
  try {
    const year = req.query.year || req.body.year;
    const result = await service.getEmployeeHistory(req.user, year);
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
