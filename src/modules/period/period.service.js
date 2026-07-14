const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();

const monthMap = {
  'Januari': 1, 'Februari': 2, 'Maret': 3, 'April': 4,
  'Mei': 5, 'Juni': 6, 'Juli': 7, 'Agustus': 8,
  'September': 9, 'Oktober': 10, 'November': 11, 'Desember': 12
};

// Berikan default object {} agar jika dipanggil tanpa filter tidak error
const getAll = async (filters = {}) => {
  const whereClause = {};

  // Jika filter year dikirimkan dan bukan string kosong
  if (filters.year) {
    // Pastikan diconvert ke Number jika tipe data kolom 'year' di DB Anda adalah Integer
    whereClause.year = Number(filters.year); 
  }

  // Masukkan objek whereClause ke dalam findMany
  const periods = await prisma.period.findMany({
    where: whereClause
  });

  // Logika pengurutan manual Anda tetap sama
  return periods.sort((a, b) => {
    // 1. Bandingkan Tahun
    if (b.year !== a.year) return b.year - a.year;
    
    // 2. Bandingkan Bulan
    return monthMap[b.month] - monthMap[a.month];
  });
};

const getById = async (id) => {
  return await prisma.period.findUnique({
    where: { id: Number(id) },
  });
};

const getPeriodDetail = async (id) => {
  const periodId = Number(id);

  // 1. Ambil data periode
  const period = await prisma.period.findUniqueOrThrow({
    where: { id: periodId },
  });

  // Ambil kriteria aktif (diurutkan berdasarkan ID agar susunan kolom di FE konsisten)
  const criteria = await prisma.criteria.findMany({
    where: { is_active: true },
    orderBy: { id: 'asc' }
  });
  
  const totalCriteriaCount = criteria.length;

  // Ambil periodEmployees beserta relasi employee
  const periodEmployees = await prisma.periodemployee.findMany({
    where: { period_id: periodId },
    include: {
      employee: true,
    },
  });

  // 2. Proses mapping data karyawan secara async paralel
  const employeesDataPromises = periodEmployees.map(async (pe) => {
    const employee = pe.employee;
    if (!employee) return null;

    // Cari data evaluasi utama milik karyawan di periode ini
    const evaluation = await prisma.evaluation.findFirst({
      where: {
        period_id: periodId,
        employee_id: employee.id,
      },
    });

    // Hitung berapa kriteria yang SUDAH dinilai
    const filledCriteriaCount = evaluation
      ? await prisma.evaluationdetail.count({
          where: { evaluation_id: evaluation.id },
        })
      : 0;

      

    // Wadah penampung data untuk dikirim ke Frontend
    const existingScores = {};   // Nilai mentah lapangan
    const calculatedScores = {}; // Langkah 1: Skor skala (1-5)
    const normalizedScores = {}; // Langkah 2: Matriks desimal R

    if (evaluation) {
      const details = await prisma.evaluationdetail.findMany({
        where: {
          evaluation_id: evaluation.id,
        },
        select: {
          criteria_id: true,
          raw_value: true,
          calculated_score: true, // Ambil data baru dari DB
          normalized_value: true, // Ambil data baru dari DB
        },
      });

      // Pecah data details ke masing-masing wadah object dictionary
      details.forEach((detail) => {
        existingScores[detail.criteria_id] = Number(detail.raw_value);
        calculatedScores[detail.criteria_id] = Number(detail.calculated_score) || 0;
        normalizedScores[detail.criteria_id] = detail.normalized_value ? Number(detail.normalized_value) : null;
      });
    }

    // Syarat mutlak penguncian status penilaian
    const isFullyEvaluated = filledCriteriaCount === totalCriteriaCount && totalCriteriaCount > 0;

    return {
      id: employee.id,
      name: employee.name,
      // Status disesuaikan dengan kondisi sistem cicilan
      status: isFullyEvaluated ? 'Sudah dinilai' : 'Belum lengkap',
      is_done: isFullyEvaluated,
      
      // 🔥 DATA UNTUK RANKING & HASIL AKHIR (LANGKAH 3)
      final_score: evaluation && evaluation.final_score ? Number(evaluation.final_score) : null,
      rank: evaluation ? evaluation.rank : null,
      
      // 🔥 DICTIONARY UNTUK FORM & TABEL LAPORAN (LANGKAH 1 & 2)
      existing_scores: existingScores,     // { criteria_id: raw_value }
      calculated_scores: calculatedScores, // { criteria_id: 1 s.d 5 }
      normalized_scores: normalizedScores, // { criteria_id: desimal / null }
    };
  });

  // Tunggu semua proses looping async selesai, lalu filter data yang null
  const resolvedEmployeesData = (await Promise.all(employeesDataPromises)).filter(Boolean);

  return {
    period_id: period.id,
    month_name: `${period.month} ${period.year}`,
    status_period: period.status,
    criteria,
    employees: resolvedEmployeesData,
  };
};

const getList = async () => {
  const periods = await prisma.period.findMany({
    select: {
      id: true,
      month: true,
      year: true,
    },
    orderBy: [
      { createdAt: 'desc' } // Catatan: Urutan teks akan alfabetis (April dulu baru Januari), nanti kita bahas di bawah jika ini jadi masalah
    ],
  });

  // Tinggal gabung langsung, ringkas banget!
  return periods.map((item) => {
    return {
      ...item,
      month_name: `${item.month} ${item.year}`, // Hasil langsung: "Januari 2026"
    };
  });
};

const getDropdown = async () => {
  // Prisma tidak punya method .distinct() langsung di findMany untuk raw select, 
  // tetapi kita bisa memanfaatkan fitur groupBy untuk mendapatkan tahun unik.
  const periods = await prisma.period.groupBy({
    by: ['year'],
    orderBy: {
      year: 'desc',
    },
  });

  return periods;
};

const getEmployeesByPeriod = async (periodId) => {
  const targetPeriodId = Number(periodId);

  const periodEmployees = await prisma.periodemployee.findMany({
    where: {
      period_id: targetPeriodId
    },
    include: {
      employee: true
    }
  });

  return periodEmployees.map((pe) => pe.employee);
};

const store = async (data) => {
  // Jalankan database transaction
  return await prisma.$transaction(async (tx) => {
    
    // 1. Buat data Periode baru
    const period = await tx.period.create({
      data: {
        month: data.month,
        year: Number(data.year),
        status: 'open',
      },
    });

    // 2. Ambil semua karyawan yang berstatus 'active'
    const employees = await tx.employee.findMany({
      where: {
        status: 'active',
      },
    });

    // 3. Siapkan data untuk bulk insert ke periodEmployee
    if (employees.length > 0) {
      const periodEmployeesData = employees.map((employee) => ({
        period_id: period.id,
        employee_id: employee.id,
        // created_at dan updated_at biasanya otomatis terisi jika di skema Prisma diset @default(now())
        // Namun jika tidak diset otomatis di schema.prisma, kamu bisa uncomment baris di bawah ini:
        // created_at: new Date(),
        // updated_at: new Date(),
      }));

      // Gunakan createMany untuk performa insert batch yang cepat
      await tx.periodemployee.createMany({
        data: periodEmployeesData,
      });
    }

    // 4. Mengembalikan data (Sama seperti return array di Laravel)
    return {
      period,
      employees,
    };
  });
};

const update = async (id, data) => {
  return await prisma.period.update({
    where: { id: Number(id) },
    data: {
        month: data.month,
        year: data.year,
        status: data.status,
    },
  });
}

// Di period.service.js
async function remove(periodId) {
  const idAsInt = Number(periodId);

  return await prisma.$transaction(async (tx) => {
    // 1. Hapus EvaluationDetail terlebih dahulu (Data paling bawah)
    // Karena EvaluationDetail merujuk ke Evaluation, kita hapus berdasarkan evaluation_id
    // Kita ambil dulu semua ID evaluation yang terkait dengan periode ini
    const evaluations = await tx.evaluation.findMany({
      where: { period_id: idAsInt }
    });
    
    const evaluationIds = evaluations.map(e => e.id);

    if (evaluationIds.length > 0) {
      await tx.evaluationdetail.deleteMany({
        where: { evaluation_id: { in: evaluationIds } }
      });
    }

    // 2. Sekarang baru bisa hapus Evaluation
    await tx.evaluation.deleteMany({
      where: { period_id: idAsInt }
    });

    // 3. Hapus PeriodEmployee (jika ada)
    await tx.periodemployee.deleteMany({
      where: { period_id: idAsInt }
    });

    // 4. Baru hapus data Period-nya
    return await tx.period.delete({
      where: { id: idAsInt }
    });
  });
}

module.exports = {
    getAll,
    getById,
    getPeriodDetail,
    getList,
    getDropdown,
    getEmployeesByPeriod,
    store,
    update,
    remove,
}
