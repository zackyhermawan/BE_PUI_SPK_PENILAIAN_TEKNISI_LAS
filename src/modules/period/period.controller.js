const service = require("./period.service");

exports.getAll = async (req, res, next) => {
    try {
        // 1. Tangkap parameter year dari URL query string
        const { year } = req.query; 
        
        // 2. Kirim parameter tersebut ke fungsi service
        const data = await service.getAll({ year }); 
        
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.getById = async (req, res, next) => {
    try {
        const data = await service.getById(req.params.id);
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.getPeriodDetail = async (req, res, next) => {
    try {
        const data = await service.getPeriodDetail(req.params.id);
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.getList = async (req, res, next) => {
    try {
        const data = await service.getList();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.getDropdown = async (req, res, next) => {
    try {
        const data = await service.getDropdown();
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.getEmployeesByPeriod = async (req, res, next) => {
  try {
    const { periodId } = req.params; // atau req.query.period_id tergantung routing Anda
    
    if (!periodId) {
      return res.status(400).json({ message: "Parameter periodId diperlukan." });
    }

    const result = await service.getEmployeesByPeriod(periodId);
    return res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

exports.store = async (req, res, next) => {
    try {
        const data = await service.store(req.body);
        res.status(201).json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.update = async (req, res, next) => {
    try {
        const data = await service.update(req.params.id, req.body);
        res.json({ success: true, data });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.destroy = async (req, res, next) => {
    try {
        await service.remove(req.params.id);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};