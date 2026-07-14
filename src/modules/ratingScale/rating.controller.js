const service = require("./rating.service");

exports.getAll = async (req, res) => {
  try {
    const filters = req.query;
    const data = await service.getall(filters);
    res.json({ success: true, data });
    } catch (err) {
    res.status(500).json({ success: false, message: err.message });
    }
};

exports.store = async (req, res) => {
  try {
    const data = await service.store(req.body);
    res.status(201).json({ success: true, data });
    } catch (err) {
    res.status(500).json({ success: false, message: err.message });
    }
};

exports.update = async (req, res) => {
  try {
    const data = await service.update(req.params.id, req.body);
    res.json({ success: true, data });
    } catch (err) {
    res.status(500).json({ success: false, message: err.message });
    }
};

exports.destroy = async (req, res) => {
  try {
    await service.remove(req.params.id);
    res.json({ success: true });
    } catch (err) {
    res.status(500).json({ success: false, message: err.message });
    }
};