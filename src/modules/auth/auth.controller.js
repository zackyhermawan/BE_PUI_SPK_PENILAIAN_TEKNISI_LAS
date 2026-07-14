const service = require("./auth.service");

exports.register = async (req, res) => {
  try {
    const user = await service.register(req.body);
    res.status(201).json({
      success: true,
      message: "Register success",
      data: user,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    const result = await service.login(username, password);

    res.json({
      success: true,
      message: "Login success",
      data: result,
    });
  } catch (err) {
    res.status(401).json({
      success: false,
      message: err.message,
    });
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    // req.user didapatkan dari middleware autentikasi JWT / Passport Anda
    const result = await service.getProfile(req.user);
    
    return res.status(200).json(result);
  } catch (error) {
    return res.status(401).json({
      status: 'error',
      message: error.message,
    });
  }
};

exports.changePassword = async (req, res, next) => {
  try {
    // Ambil user ID dari request user (asumsinya sudah lewat auth middleware)
    const userId = req.user.id; 
    const { new_password } = req.body;

    // Validasi input sederhana
    if (!new_password) {
      return res.status(400).json({
        status: "error",
        message: "Password baru wajib diisi"
      });
    }

    // Panggil fungsi dari service
    const updatedUser = await service.changePassword(userId, new_password);

    // Kembalikan response sukses beserta data user yang diupdate (mirip return $user)
    return res.status(200).json({
      status: "success",
      message: "Password berhasil diperbarui",
      data: updatedUser
    });

  } catch (error) {
    // Lempar ke error handling middleware bawaan Express-mu
    next(error); 
  }
};