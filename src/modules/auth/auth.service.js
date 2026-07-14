const { PrismaClient } = require("@prisma/client");

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const prisma = new PrismaClient();

const register = async (data) => {
  const hashedPassword = await bcrypt.hash(data.password, 10);

  const user = await prisma.user.create({
    data: {
      name: data.name,
      username: data.username,
      password: hashedPassword,
      role: data.role || "owner",
      workshop_name: data.workshop_name,
      workshop_address: data.workshop_address,
    },
  });

  return user;
};

const login = async (username, password) => {
  const user = await prisma.user.findUnique({
    where: { username },
  });

  if (!user) {
    throw new Error("Pengguna tidak ditemukan");
  }

  const isMatch = await bcrypt.compare(password, user.password);

  if (!isMatch) {
    throw new Error("Password salah");
  }

  const token = jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
    },
    process.env.JWT_SECRET || "sfgjigj204503450#$f34jgerkg-09g8sdfg34j5h6",
    { expiresIn: process.env.JWT_EXPIRES_IN },
  );


  return { user, token };
};


const getProfile = async (userFromToken) => {
  if (!userFromToken || !userFromToken.id) {
    throw new Error('User tidak ditemukan atau tidak terautentikasi.');
  }

  // 🌟 Tarik data lengkap user dari database berdasarkan ID dari token
  const user = await prisma.user.findUnique({
    where: { id: Number(userFromToken.id) },
  });

  if (!user) {
    throw new Error('Data user tidak ditemukan di database.');
  }

  // Format tanggal dibuatnya akun
  const formatter = new Intl.DateTimeFormat('id-ID', {
    month: 'long',
    year: 'numeric',
  });
  
  // Sesuaikan nama kolom tanggal di schema kamu (createdAt atau created_at)
  const userCreatedAt = user.created_at || user.createdAt;
  const createdAtFormatted = userCreatedAt ? formatter.format(new Date(userCreatedAt)) : '-';

  return {
    status: 'success',
    data: {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
      nama_bengkel: user.workshop_name ?? 'Nama Bengkel Belum Diatur',
      alamat_bengkel: user.workshop_address ?? 'Alamat Belum Diatur',
      created_at_formatted: createdAtFormatted,
    },
  };
};

const changePassword = async (userId, newPassword) => {
  // 1. Hash password baru (Angka 10 adalah saltRounds, standard keamanan)
  const hashedPassword = await bcrypt.hash(newPassword, 10);

  // 2. Update password user di database pakai Prisma
  return await prisma.user.update({
    where: { 
      id: Number(userId) 
    },
    data: {
      password: hashedPassword,
    },
    // select ini opsional, gunanya agar data password yang sudah di-hash 
    // tidak ikut dikembalikan/di-return ke controller demi keamanan
    select: {
      id: true,
      name: true,
      username: true,
      role: true,
    }
  });
};

module.exports = {
  register,
  login,
  getProfile,
  changePassword,
};