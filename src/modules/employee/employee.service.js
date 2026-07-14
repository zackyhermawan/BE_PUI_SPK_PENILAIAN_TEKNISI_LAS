const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcrypt");
const prisma = new PrismaClient();

const getAll = async (filters = {}) => {
  console.log("FILTER:", filters);

  const { search, status } = filters;
  
  console.log("SEARCH:", search);
  console.log("TYPE:", typeof search);

  const whereCondition = {};

  if (status) {
    whereCondition.status = status;
  }

  if (search) {
    whereCondition.OR = [
      { name: { contains: search, } },
      { code: { contains: search, } },
    ];
  }

  const employees = await prisma.employee.findMany({
    where: whereCondition,
    orderBy: { id: "desc" },
  });


  return employees.map((employee) => {
    const formattedBirthDate = employee.birth_date
      ? new Date(employee.birth_date).toLocaleDateString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : null;

    return {
      ...employee,
      birth_date_formatted: formattedBirthDate,
    };
  });
};

const getById = async (id) => {
  return await prisma.employee.findUnique({
    where: { id: Number(id) },
  });
};

const getProfile = async (user) => {
  const employee = await prisma.employee.findFirst({
    where: { user_id: user.id },
  });

  if (!employee) return null;

  // Format tanggal ala Carbon::parse()->format('d F Y') versi Indonesia
  const formatter = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  
  employee.birth_date_formatted = formatter.format(new Date(employee.birth_date));

  return employee;
};

const store = async (data) => {
  // DB::beginTransaction() di Prisma menggunakan $transaction
  return await prisma.$transaction(async (tx) => {
    // Hash password menggunakan bcrypt (asumsi salt round = 10)
    const hashedPassword = await bcrypt.hash(data.birth_date, 10);

    const user = await tx.user.create({
      data: {
        name: data.name,
        username: data.code,
        password: hashedPassword,
        role: 'user',
      },
    });

    const employee = await tx.employee.create({
      data: {
        code: data.code,
        name: data.name,
        birth_date: new Date(data.birth_date), 
        phone: data.phone,
        status: 'active',
        user_id: user.id,
      },
    });

    return employee;
  });
};

const update = async (id, data) => {
  return await prisma.$transaction(async (tx) => {
    // Laravel: findOrFail -> Prisma: update/findUniqueOrThrow
    const employee = await tx.employee.findUniqueOrThrow({
      where: { id: Number(id) },
    });

    // 1. Update data pada tabel Employees
    const updatedEmployee = await tx.employee.update({
      where: { id: employee.id },
      data: {
        code: data.code,
        name: data.name,
        birth_date: data.birth_date ? new Date(data.birth_date) : undefined,
        phone: data.phone,
        status: data.status,
      },
    });

    // 2. Cari dan update akun User yang terhubung
    if (employee.user_id) {
      const hashedPassword = data.birth_date ? await bcrypt.hash(data.birth_date, 10) : undefined;
      
      await tx.user.update({
        where: { id: employee.user_id },
        data: {
          name: data.name,
          username: data.code,
          ...(hashedPassword && { password: hashedPassword }), // Update password hanya jika birth_date berubah
        },
      });
    }

    return updatedEmployee;
  });
};

const destroy = async (id) => {
  return await prisma.$transaction(async (tx) => {
    // 1. Cari tahu dulu data employee yang mau dihapus untuk mengambil user_id-nya
    const employee = await tx.employee.findUnique({
      where: { id: Number(id) },
    });

    // Jika karyawan tidak ditemukan, langsung return false
    if (!employee) return false;

    // 2. Hapus data Employee terlebih dahulu (karena employee memiliki Foreign Key ke user)
    await tx.employee.delete({
      where: { id: employee.id },
    });

    // 3. Jika employee tersebut punya akun user, hapus juga akun user-nya
    if (employee.user_id) {
      await tx.user.delete({
        where: { id: employee.user_id },
      });
    }

    return true;
  });
};

const activeEmployees = async (periodId) => {
  // Ambil data dasar karyawan aktif order by created_at desc
  let employees = await prisma.employee.findMany({
    where: { status: 'active' },
    orderBy: { created_at: 'desc' },
    include: {
      evaluations: true, // Diperlukan untuk simulasi whereHas / orWhereDoesntHave
    },
  });

  if (periodId) {
    const targetPeriodId = Number(periodId);
    
    // Filter logika: Ada evaluasi di periode tersebut OR tidak ada evaluasi sama sekali di periode tersebut
    employees = employees.filter((emp) => {
      const hasEvaluationInPeriod = emp.evaluations.some((ev) => ev.period_id === targetPeriodId);
      const noEvaluationInPeriod = !emp.evaluations.some((ev) => ev.period_id === targetPeriodId);
      
      return hasEvaluationInPeriod || noEvaluationInPeriod; 
      // Catatan: Di Laravel logika ini mencakup "semua" karena kondisi OR ini bertolak belakang. 
      // Jika bernilai true semua, Anda bisa sesuaikan filter bisnis aslinya jika ada kekeliruan logika di query asal.
    });
  }

  return employees;
};

const getEmployeeHistory = async (user, year) => {
  const employee = await prisma.employee.findFirst({
    where: {
      user_id: user.id,
    },
  });

  if (!employee) return [];

  const whereCondition = {
    employee_id: employee.id,
    final_score: {
      gt: 0,
      not: null,
    },
    rank: {
      gt: 0,
      not: null,
    },
  };

  if (year && year !== 'Semua') {
    whereCondition.period = {
      year: Number(year),
    };
  }

  const evaluations = await prisma.evaluation.findMany({
    where: whereCondition,
    include: {
      employee: true,
      period: true,
      evaluationdetail: {
        include: {
          criteria: true,
        },
      },
    },
    orderBy: [
      { period: { year: 'desc' } },
      {period: {createdAt: "desc"}}
    ],
  });

  return evaluations.map((item) => {
    const monthName = item.period?.month ? String(item.period.month).trim() : '';
    const yearName = item.period?.year ?? '';
    let periodeString = 'Periode Tidak Diketahui';

    if (monthName && yearName) {
      periodeString = `${monthName} ${yearName}`;
    } else if (yearName) {
      periodeString = `Tahun ${yearName}`;
    }

    // ----------------------------------------------------
    // BUILD DATA STRUKTUR UNTUK KEBUTUHAN TAMPILAN FLUTTER
    // ----------------------------------------------------
    const aspek = {};
    const konversi = {};
    const normalisasi = {};

    // 1. Olah Aspek Makro (Group Status)
    const grouped = {};
    item.evaluationdetail.forEach((detail) => {
      const groupName = detail.criteria.group_name;
      if (!grouped[groupName]) grouped[groupName] = [];
      grouped[groupName].push(Number(detail.calculated_score));
    });

    Object.entries(grouped).forEach(([groupName, scores]) => {
      const average = scores.reduce((a, b) => a + b, 0) / scores.length;
      let category = 'Kurang';
      if (average >= 4.5) category = 'Sangat Baik';
      else if (average >= 3.5) category = 'Baik';
      else if (average >= 2.5) category = 'Cukup';
      
      aspek[groupName] = category; // Format output: { "Presensi": "Baik" }
    });

    // 2. Olah Nilai Kriteria (Konversi & Normalisasi)
    item.evaluationdetail.forEach((detail) => {
      const criteriaName = detail.criteria.name;

      // Masuk ke struktur konversi: { "Kriteria A": { "mentah": 90, "skala": 4 } }
      konversi[criteriaName] = {
        mentah: Number(detail.raw_value ?? 0),
        skala: Number(detail.calculated_score ?? 0),
      };

      // Masuk ke struktur normalisasi: { "Kriteria A": "0.850" }
      // Dipastikan dikirim sebagai string berformat 3 angka belakang koma dari backend
      const normValue = Number(detail.normalized_value ?? 0); 
      normalisasi[criteriaName] = normValue.toFixed(3);
    });

    return {
      id: item.id,
      employee_name: item.employee.name,
      employee_code: item.employee.employee_code,
      final_score: Number(item.final_score ?? 0),
      result_note: item.result_note ?? 'Cukup',
      periode: periodeString,
      rank: item.rank ?? 0,
      
      // Tiga field mutlak utama request Flutter UI
      aspek: aspek,
      konversi: konversi,
      normalisasi: normalisasi,

      created_at: item.createdAt,
    };
  });
};

module.exports = {
    getAll,
    getById,
    getProfile,
    store,
    update,
    destroy,
    activeEmployees,
    getEmployeeHistory
};
