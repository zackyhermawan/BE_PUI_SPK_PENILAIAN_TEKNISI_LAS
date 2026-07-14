const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const getAll = async (queryParam) => {
  let periodId = queryParam.period_id ? Number(queryParam.period_id) : null;
  const employeeId = queryParam.employee_id ? Number(queryParam.employee_id) : null;
  const search = queryParam.search;
  const perPage = Number(queryParam.per_page) || 10;
  const page = Number(queryParam.page) || 1;
  const skip = (page - 1) * perPage;

  // Jika period_id tidak dikirim, ambil ID periode terbaru
  if (!periodId) {
    const latestPeriod = await prisma.period.findFirst({
      orderBy: { id: 'desc' },
      select: { id: true }
    });
    if (latestPeriod) periodId = latestPeriod.id;
  }

  // Bangun klausa AND dinamis untuk filter Prisma (Pengganti ->when())
  const andConditions = [];

  if (periodId) {
    andConditions.push({
      evaluation: { period_id: periodId }
    });
  }

  if (employeeId) {
    andConditions.push({
      evaluation: { employee_id: employeeId }
    });
  }

  if (search) {
    andConditions.push({
      evaluation: {
        employee: {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { code: { contains: search, mode: 'insensitive' } }
          ]
        }
      }
    });
  }

  const whereClause = andConditions.length > 0 ? { AND: andConditions } : {};

  // Ambil data detail dan total baris secara paralel untuk pagination
  const [total, data] = await prisma.$transaction([
    prisma.evaluationdetail.count({ where: whereClause }),
    prisma.evaluationdetail.findMany({
      where: whereClause,
      include: {
        evaluation: {
          include: {
            employee: true,
            period: true
          }
        },
        criteria: true,
      },
      orderBy: { id: 'desc' }, // mirip ->latest()
      skip: skip,
      take: perPage
    })
  ]);

  // Format response mirip pagination Laravel
  return {
    current_page: page,
    data: data,
    per_page: perPage,
    total: total,
    last_page: Math.ceil(total / perPage)
  };
};

const getByPeriod = async (periodId) => {
  const targetPeriodId = Number(periodId);

  // Mengambil data Evaluation dengan teknik nested include (Eager Loading ala Laravel)
  const evaluations = await prisma.evaluation.findMany({
    where: {
      period_id: targetPeriodId,
    },
    include: {
      employee: true,
      // Load relation table evaluationDetails beserta relasi di dalamnya
      evaluationdetail: {
        include: {
          criteria: true,
        },
      },
    },
  });

  return evaluations;
};

const getByRanking = async () => {
  // Cari periode terbaru yang sudah memiliki nilai 'final_score'
  const latestPeriod = await prisma.period.findFirst({
    where: {
      evaluations: {
        some: { final_score: { not: null } }
      }
    },
    orderBy: [
      { year: 'desc' },
      { id: 'desc' }
    ]
  });

  if (!latestPeriod) {
    return [];
  }

  // Ambil evaluasi berdasarkan periode tersebut yang final_score-nya tidak null
  const evaluations = await prisma.evaluation.findMany({
    where: {
      period_id: latestPeriod.id,
      final_score: { not: null }
    },
    include: {
      employee: true
    },
    orderBy: {
      final_score: 'desc'
    }
  });

  // Map data menjadi leaderboard/ranking
  return evaluations.map((item, index) => ({
    rank: index + 1,
    name: item.employee?.name ?? '-',
    score: item.final_score,
    period: item.period_id
  }));
};

/**
 * 1. FUNGSI PEMBANTU KONVERSI (IF-ELSE STATIS)
 * Silakan sesuaikan ID (case 1, 2, dst) dengan ID Kriteria asli di database kamu.
 * Rentang nilai (min/max) juga bisa kamu ubah sesuai kesepakatan dengan bengkel.
 */
function konversiDataRiilKeSkala(criteriaId, rawValue) {
  const value = Number(rawValue);
  const id = Number(criteriaId);

  // Kehadiran (Benefit)
  if (id === 1) {
    if (value >= 24) return 5;
    if (value >= 22) return 4;
    if (value >= 19) return 3;
    if (value >= 16) return 2;
    return 1;
  }

  // Keterlambatan (Cost)
  if (id === 2) {
    if (value === 0) return 5;
    if (value <= 2) return 4;
    if (value <= 5) return 3;
    if (value <= 8) return 2;
    return 1;
  }

  // Sisa Potongan Besi Terbuang (Cost)
  if (id === 3) {
    if (value <= 1) return 5;
    if (value <= 3) return 4;
    if (value <= 5) return 3;
    if (value <= 8) return 2;
    return 1;
  }

  // Jam Kerja Lembur (Cost)
  if (id === 4) {
    if (value === 0) return 5;
    if (value <= 8) return 4;
    if (value <= 16) return 3;
    if (value <= 24) return 2;
    return 1;
  }

  // Rework (Cost)
  if (id === 5) {
    if (value === 0) return 5;
    if (value === 1) return 4;
    if (value === 2) return 3;
    if (value === 3) return 2;
    return 1;
  }

  // Komplain (Cost)
  if (id === 6) {
    if (value === 0) return 5;
    if (value === 1) return 4;
    if (value === 2) return 3;
    if (value === 3) return 2;
    return 1;
  }

  return 1;
}
/**
 * 2. FUNGSI UTAMA STORE BATCH YANG SUDAH DIREVISI
 */
const storeBatch = async (data) => {
  return await prisma.$transaction(async (tx) => {
    const periodId = Number(data.period_id);
    const shouldFinalize = data.finalize === true;

    // 1. Ambil data periode & pastikan statusnya masih open
    const period = await tx.period.findUniqueOrThrow({
      where: { id: periodId }
    });

    if (period.status === 'closed') {
      throw new Error("Penilaian tidak dapat diubah karena periode sudah diproses.");
    }

    // Ambil master kriteria aktif untuk acuan hitung total kriteria wajib
    const masterCriteria = await tx.criteria.findMany({
      where: { is_active: true }
    });
    const totalWajibKriteria = masterCriteria.length;

    // 2. Mengelompokkan data request berdasarkan employee_id
    const evaluationsByEmployee = {};
    data.evaluations.forEach(item => {
      if (!evaluationsByEmployee[item.employee_id]) {
        evaluationsByEmployee[item.employee_id] = [];
      }
      evaluationsByEmployee[item.employee_id].push(item);
    });

    // 3. Looping untuk Simpan/Update Penilaian (Fase Nyicil)
    for (const employeeIdStr in evaluationsByEmployee) {
      const employeeId = Number(employeeIdStr);
      const items = evaluationsByEmployee[employeeIdStr];

      // Validasi apakah employee terdaftar di snapshot periode ini
      const periodEmployeeExists = await tx.periodemployee.findFirst({
        where: { period_id: periodId, employee_id: employeeId }
      });

      if (!periodEmployeeExists) {
        throw new Error(`Karyawan dengan ID ${employeeId} tidak terdaftar pada periode ini.`);
      }

      // Upsert data Evaluation Utama
      let evaluation = await tx.evaluation.findFirst({
        where: { employee_id: employeeId, period_id: periodId }
      });

      if (!evaluation) {
        evaluation = await tx.evaluation.create({
          data: { employee_id: employeeId, period_id: periodId }
        });
      }

      // Looping untuk menyimpan/mengubah detail kriteria (EvaluationDetail)
      for (const item of items) {
        const criteriaId = Number(item.criteria_id);
        
        // 🚀 SEKARANG SEMUA KRITERIA MENGGUNAKAN LOGIKA NORMAL (FIXED)
        const rawValueInput = (item.raw_value === null || item.raw_value === undefined || item.raw_value === '')
          ? null
          : Number(item.raw_value);

        // Jika nilai mentah kosong/null, lewati proses penyimpanan row ini
        if (rawValueInput === null) continue;

        // Ambil skala penilaian berdasarkan hasil rawValueInput
        const matchScale = await tx.ratingscale.findFirst({
          where: {
            criteria_id: criteriaId,
            min_value: { lte: rawValueInput },
            max_value: { gte: rawValueInput }
          }
        });

        // Pastikan di-convert ke Number dan kalau tidak ketemu default-nya 1
        const calculatedScore = matchScale ? Number(matchScale.score) : 1;

        // Proses Upsert ke database
        await tx.evaluationdetail.upsert({
          where: {
            evaluation_id_criteria_id: {
              evaluation_id: evaluation.id,
              criteria_id: criteriaId
            }
          },
          update: {
            raw_value: rawValueInput,
            calculated_score: calculatedScore,
            normalized_value: null 
          },
          create: {
            evaluation_id: evaluation.id,
            criteria_id: criteriaId,
            raw_value: rawValueInput,
            calculated_score: calculatedScore
          }
        });
      }
    }

    // =========================================================================
    // 🔥 FITUR 2: PENGECEKAN KELENGKAPAN DATA UNTUK PROSES SAW & AUTO-CLOSED
    // =========================================================================
    
    // Ambil total target karyawan yang seharusnya dinilai pada periode ini
    const totalKaryawanPeriode = await tx.periodemployee.count({
      where: { period_id: periodId }
    });

    // Ambil semua evaluasi yang datanya sudah masuk untuk periode ini
    const currentEvaluations = await tx.evaluation.findMany({
      where: { period_id: periodId },
      include: { evaluationdetail: true }
    });

    // Validasi kelengkapan: Harus memenuhi kuota jumlah karyawan DAN seluruh kriteria wajib harus terisi terinput angka
    const apakahSemuaKaryawanSudahAda = currentEvaluations.length === totalKaryawanPeriode;
    const apakahSemuaKriteriaTerisi = currentEvaluations.every(ev => ev.evaluationdetail.length === totalWajibKriteria);

    const isComplete = apakahSemuaKaryawanSudahAda && apakahSemuaKriteriaTerisi;

    if (isComplete && shouldFinalize) {
      console.log('🚀 Data Penilaian Lengkap 100%! Memulai Kalkulasi Metode SAW...');

      // --- TAHAP A: CARI NILAI MAX UNTUK TIAP KRITERIA (ALL-BENEFIT) ---
      const maxValues = {};
      masterCriteria.forEach(crit => {
        maxValues[crit.id] = 0;
      });

      // Lakukan looping pencarian nilai tertinggi dari calculated_score yang terkumpul
      currentEvaluations.forEach(ev => {
        ev.evaluationdetail.forEach(detail => {
          const scoreNum = Number(detail.calculated_score);
          if (scoreNum > maxValues[detail.criteria_id]) {
            maxValues[detail.criteria_id] = scoreNum;
          }
        });
      });

      // --- TAHAP B: HITUNG & UPDATE MATRIKS NORMALISASI (R) ---
      for (const ev of currentEvaluations) {
        for (const detail of ev.evaluationdetail) {
          const scoreNum = Number(detail.calculated_score);
          const max = maxValues[detail.criteria_id] || 1;
          
          // Rumus All-Benefit: Nilai / Max
          const normalized = scoreNum / max;

          await tx.evaluationdetail.update({
            where: { id: detail.id },
            data: { normalized_value: normalized }
          });
          
          // Perbarui local properti untuk keperluan kalkulasi nilai akhir di bawah
          detail.normalized_value = normalized;
        }
      }

      // --- TAHAP C: HITUNG NILAI AKHIR (V) UNTUK MASING-MASING KARYAWAN ---
      const listHasilAkhir = [];

      currentEvaluations.forEach(ev => {
        let totalV = 0;

        ev.evaluationdetail.forEach(detail => {
          const criteriaObj = masterCriteria.find(c => c.id === detail.criteria_id);
          const bobotW = criteriaObj ? Number(criteriaObj.weight) : 0;
          const nilaiR = Number(detail.normalized_value) || 0;

          // Rumus Inti SAW: Σ (R_ij * W_j)
          totalV += nilaiR * bobotW;
        });

        listHasilAkhir.push({
          evaluationId: ev.id,
          totalSkorV: totalV
        });
      });

      // --- TAHAP D: PROSES PERANKINGAN (SORT DESCENDING) ---
      listHasilAkhir.sort((a, b) => b.totalSkorV - a.totalSkorV);

      // --- TAHAP E: UPDATE EVALUATION UTAMA & LOCK STATUS PERIODE (CLOSED) ---
      for (let index = 0; index < listHasilAkhir.length; index++) {
        const item = listHasilAkhir[index];
        const score = item.totalSkorV;
        
        let resultNote = "Terburuk";
        if (score >= 0.85) resultNote = "Terbaik";
        else if (score >= 0.70) resultNote = "Baik";
        else if (score >= 0.55) resultNote = "Cukup";
        else if (score >= 0.40) resultNote = "Buruk";
        else resultNote = "Terburuk";

        await tx.evaluation.update({
          where: { id: item.evaluationId },
          data: {
            final_score: score,
            rank: index + 1,
            result_note: resultNote
          }
        });
      }

      await tx.period.update({
        where: { id: periodId },
        data: { status: 'closed' }
      });

      console.log('🏁 Metode SAW Sukses. Periode Resmi Dikunci (Closed).');
    }  else {
      if (isComplete) {
        console.log('✅ Semua data lengkap. Menunggu konfirmasi finalisasi dari pengguna.');
      } else {
        console.log('📝 Nilai berhasil dicicil disimpan. Menunggu seluruh data karyawan diisi lengkap...');
      }
    }

    return {
      success: true,
      is_complete: isComplete,
      finalized: isComplete && shouldFinalize
    };
  }, {
    timeout: 30000
  });
};

const getNormalizationMatrix = async (id) => {
  const periodId = Number(id);

  // 1. Ambil data periode utama
  const period = await prisma.period.findUniqueOrThrow({
    where: { id: periodId },
  });

  // 2. Ambil master kriteria aktif (urut ID agar kolom di FE konsisten)
  const criteria = await prisma.criteria.findMany({
    where: { is_active: true },
    orderBy: { id: 'asc' }
  });

  // 3. Ambil relasi periodEmployees
  const periodEmployees = await prisma.periodemployee.findMany({
    where: { period_id: periodId },
    include: {
      employee: true,
    },
  });

  // 4. Mapping baris matriks R
  const matrixDataPromises = periodEmployees.map(async (pe) => {
    const employee = pe.employee;
    if (!employee) return null;

    const evaluation = await prisma.evaluation.findFirst({
      where: {
        period_id: periodId,
        employee_id: employee.id,
      },
    });

    const normalizedScores = {};

    if (evaluation) {
      const details = await prisma.evaluationdetail.findMany({
        where: { evaluation_id: evaluation.id },
        select: {
          criteria_id: true,
          normalized_value: true,
        },
      });

      details.forEach((detail) => {
        normalizedScores[detail.criteria_id] = detail.normalized_value 
          ? Number(detail.normalized_value) 
          : null; // null artinya masih dicicil, belum dihitung SAW
      });
    }

    return {
      id: employee.id,
      name: employee.name,
      normalized_scores: normalizedScores,
    };
  });

  const resolvedMatrixData = (await Promise.all(matrixDataPromises)).filter(Boolean);

  return {
    period_id: period.id,
    month_name: `${period.month} ${period.year}`,
    status_period: period.status,
    criteria,
    matrix_rows: resolvedMatrixData,
  };
};

// Di dalam file: src/modules/period/period.service.js

const getResults = async (id) => {
  const periodId = Number(id);

  const period = await prisma.period.findUniqueOrThrow({
    where: { id: periodId },
  });

  const evaluations = await prisma.evaluation.findMany({
    where: { period_id: periodId, final_score: { not: null } },
    include: {
      employee: true,
      evaluationdetail: {
        
        include: { criteria: true }
      }
    },
    orderBy: { rank: 'asc' }
  });

  const rankingsData = evaluations.map((evalData) => {
    // 1. Hitung rata-rata skor per group berdasarkan 'calculated_score'
    const groups = {};
    evalData.evaluationdetail.forEach(d => {
      const gName = d.criteria.group_name;
      if (!groups[gName]) groups[gName] = { total: 0, count: 0 };
      groups[gName].total += Number(d.calculated_score);
      groups[gName].count += 1;
    });

    // 2. Ubah rata-rata menjadi Label Status
    const groupStatus = {};
    Object.keys(groups).forEach(gName => {
      const avg = groups[gName].total / groups[gName].count;
      
      // LOGIKA LABEL STATUS
      if (avg >= 4.5) groupStatus[gName] = 'Sangat Baik';
      else if (avg >= 3.5) groupStatus[gName] = 'Baik';
      else if (avg >= 2.5) groupStatus[gName] = 'Cukup';
      else if (avg >= 1.5) groupStatus[gName] = 'Kurang';
      else groupStatus[gName] = 'Sangat Kurang';
    });

    return {
      id: evalData.employee.id,
      name: evalData.employee.name,
      final_score: Number(evalData.final_score),
      result_note: evalData.result_note,
      rank: evalData.rank,
      // 🔥 INI DIA: Data baru yang dikirim ke frontend
      group_status: groupStatus 
    };
  });

  return {
    period_id: period.id,
    rankings: period.status === 'closed' ? rankingsData : []
  };
};

module.exports = {
  getAll,
  getByPeriod,
  getByRanking,
  storeBatch,
  getNormalizationMatrix,
  getResults
};