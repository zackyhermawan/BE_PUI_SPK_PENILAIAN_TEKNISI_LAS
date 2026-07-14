const service = require("./criteria.service");

exports.getAll = async (req, res) => {
  try {
    const filters = req.query;
    const data = await service.getAll(filters);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getAllActive = async (req, res) => {
  try {
    const data = await service.getActive();
    res.json({ success: true, data });
  }

    catch (err) {
    res.status(500).json({ success: false, message: err.message });
    }
};

exports.getTotalWeight = async (req, res) => {
  try {
    const totalWeight = await service.getTotalWeight();
    res.json({ success: true, data: { totalWeight } });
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

exports.create = async (req, res) => {
  try {
    const data = await service.create(req.body);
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

exports.remove = async (req, res) => {
  try {
    const data = await service.remove(req.params.id);
    res.json({ success: true, message: "Deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};