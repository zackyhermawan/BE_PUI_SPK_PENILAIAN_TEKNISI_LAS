const prisma = require("../../config/prisma");

const getAll = async (filters = {}) => {
  const {search, type} = filters;

  const whereCondition = {};

  if(type) {
    whereCondition.type = type;
  }

  if(search) {
    whereCondition.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { group_name: { contains: search, mode: 'insensitive' } }
    ];
  }


  return await prisma.criteria.findMany({
    where: whereCondition,
    orderBy: { id: "asc" },
  });
};

const getActive = async () => {
  return await prisma.criteria.findMany({
    where: { is_active: true },
    orderBy: { id: "asc" },
  });
}

const getTotalWeight = async () => {
  const criteria = await prisma.criteria.findMany({
    where: { is_active: true },
  });

  return criteria.reduce((total, criterion) => total + criterion.weight, 0);
}

const getById = async (id) => {
  return await prisma.criteria.findUnique({
    where: { id: Number(id) },
  });
};

const create = async (data) => {
  return await prisma.criteria.create({
    data: {
      name: data.name,
      group_name: data.group_name,
      weight: data.weight,
      type: data.type,
      is_active: data.is_active ?? true,
    },
  });
};

const update = async (id, data) => {
  return await prisma.criteria.update({
    where: { id: Number(id) },
    data: {
      name: data.name,
      group_name: data.group_name,
      weight: data.weight,
      type: data.type,
      is_active: data.is_active,
    },
  });
};

const remove = async (id) => {
  return await prisma.criteria.delete({
    where: { id: Number(id) },
  });
};

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
  getActive,
  getTotalWeight
};