const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const getall = async (filters = {}) => {
  const {search} = filters;

  const whereCondition = {};

  if(search) {
    whereCondition.criteria = {
      OR: [
        {
          name: {
            contains: search
          },
        },
        {
          group_name: {
            contains: search
          }
        }
      ]
    }
  }

  const result = await prisma.ratingscale.findMany({
    where: whereCondition,
    include: {
      criteria: true
    },
    orderBy: [
      {
        criteria: {
          createdAt: "asc" // Urutkan berdasarkan Nama Kriteria dari A-Z (atau pakai 'createdAt' jika mau urut waktu buat)
        }
      },
      {
        score: "desc" // Kemudian di dalam kriteria tersebut, urutkan dari Skor Tertinggi ke Terendah
      }
    ],
  });


  return result.map((item) => ({
    ...item,
    min: Number(item.min_value), // Pastikan field min berbentuk angka
    max: Number(item.max_value), // Pastikan field max berbentuk angka
    score: Number(item.score),
  }));
};

const store = async (data) => {
  return await prisma.ratingscale.create({
    data: {
      criteria_id: Number(data.criteria_id),
      score: Number(data.score),
      min_value: Number(data.min_value),
      max_value: Number(data.max_value)
    },
  });
}

const update = async (id, data) => {
  return await prisma.ratingscale.update({
    where: { id: Number(id) },
    data: {
        criteria_id: Number(data.criteria_id),
        score: Number(data.score),
        min_value: Number(data.min_value),
        max_value: Number(data.max_value)
    },
  });
}

const remove = async (id) => {
  return await prisma.ratingscale.delete({
    where: { id: Number(id) },
    });
}

module.exports = {
  getall,
  store,
  update,
  remove,
};