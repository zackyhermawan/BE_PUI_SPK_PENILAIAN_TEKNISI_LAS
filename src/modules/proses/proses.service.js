const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// Fungsi helper internal untuk mendapatkan deskripsi nilai (getDescription)
const getDescription = (rank, score, totalKaryawan) => {
  if (score >= 0.95) return "Terbaik";
  if (score >= 0.80) return "Bagus";
  if (score >= 0.60) return "Cukup";
  if (score >= 0.40) return "Kurang";
  return "Buruk";
};

const calculate = async (targetPeriodId) => {
  return await prisma.$transaction(async (tx) => {
    const periodIdNormalized = Number(targetPeriodId);

    const period = await tx.period.findUnique({
      where: { id: periodIdNormalized }
    });

    if (!period) throw new Error("Periode tidak ditemukan.");
    
    // Mencegah proses jika status sudah closed
    if (period.status === 'closed') {
      throw new Error("Periode ini sudah diproses dan statusnya sudah tertutup.");
    }

    // 1. Ambil kriteria dengan urutan ASC agar sinkron dengan baris Excel
    const criterias = await tx.criteria.findMany({
      where: { is_active: true },
      orderBy: { id: "asc" }
    });
    const totalWeight = criterias.reduce((sum, c) => sum + Number(c.weight), 0);

    // 2. Ambil detail evaluasi
    const details = await tx.evaluationDetail.findMany({
      where: { evaluation: { period_id: periodIdNormalized } },
      include: { evaluation: true, criteria: true }
    });

    if (details.length === 0) {
      throw new Error("Belum ada data evaluasi yang diisi untuk periode ini.");
    }

    // 3. Bangun matriks keputusan berdasarkan nilai skala (calculated_score)
    const matrix = {};
    const mapEvaluationId = {};

    details.forEach((item) => {
      const empId = item.evaluation.employee_id;
      if (!matrix[empId]) matrix[empId] = {};
      
      matrix[empId][item.criteria_id] = Number(item.calculated_score);
      mapEvaluationId[empId] = item.evaluation.id;

      console.log(
        item.evaluation.employee_id,
        item.criteria_id,
        item.raw_value,
        item.calculated_score
      );
    });
    
    // 4. Hitung Nilai Pembanding (Gunakan MAX untuk semua kriteria karena data sudah berupa SKALA BENAR)
    const referenceValues = {};
    for (const criteria of criterias) {
      const values = [];
      for (const empId in matrix) {
        if (matrix[empId][criteria.id] !== undefined) {
          values.push(matrix[empId][criteria.id]);
        }
      }
      
      // SINKRONISASI EXCEL: Karena data sudah dikonversi (Skala Besar = Bagus), pembaginya adalah nilai terbesar (MAX)
      referenceValues[criteria.id] = values.length > 0 ? Math.max(...values) : 5;
    }
    
    // 5. Normalisasi & Perhitungan Skor Akhir
    let results = [];
    for (const empIdStr in matrix) {
      const empId = Number(empIdStr);
      const scores = matrix[empIdStr];
      let total = 0;

      for (const criteria of criterias) {
        if (scores[criteria.id] === undefined) {
          throw new Error(
            `Karyawan ID ${empId} belum memiliki nilai untuk kriteria ${criteria.name}`
          );
        }

        const value = Number(scores[criteria.id]);
        const maxRef = referenceValues[criteria.id] || 5;

        // Gunakan rumus Benefit SAW secara merata: Value / MAX_Skala_Kelompok
        const r = value / maxRef;

        const relativeWeight = Number(criteria.weight) / totalWeight;
        total += r * relativeWeight;
      }

      for (const criteria of criterias) {
      const value = scores[criteria.id];
      const ref = referenceValues[criteria.id];
      const r = value / ref;
    }

      // Tentukan predikat note berdasarkan hasil skor akhir (Sesuai range standar UI lu)
      let note = 'Cukup';
      if (total >= 0.90) note = 'Terbaik';
      else if (total >= 0.80) note = 'Bagus';
      else if (total >= 0.70) note = 'Cukup';
      else note = 'Kurang';

      results.push({
        employee_id: empId,
        evaluation_id: mapEvaluationId[empId],
        score: Number(total.toFixed(6)),
        note: note
      });
      
    }

    // 6. Urutkan Ranking (Skor Tertinggi ke Terendah)
    results.sort((a, b) => b.score - a.score);

    // 7. Simpan perubahan ke Database
    for (let i = 0; i < results.length; i++) {
      await tx.evaluation.update({
        where: { id: results[i].evaluation_id },
        data: {
          final_score: results[i].score,
          rank: i + 1,
          result_note: results[i].note
        }
      });
    }

    await tx.period.update({
      where: { id: periodIdNormalized },
      data: { status: 'closed' }
    });

    return results;
  });
};



const getCategory = (score) => {
  if (score >= 4.5) return 'Sangat Baik';
  if (score >= 3.5) return 'Baik';
  if (score >= 2.5) return 'Cukup';
  if (score >= 1.5) return 'Kurang';
  return 'Sangat Kurang';
};

const getResults = async (queryParam) => {
  const latestPeriod = await prisma.period.findFirst({
    where: {
      evaluations: {
        some: {
          final_score: { not: null },
        },
      },
    },
    orderBy: [
      { year: "desc" },
      { month: "desc" },
    ],
  });
  
  // ... setelah dapet latestPeriod
  if (!latestPeriod) {
    return { selected_period: null, evaluations: null };
  }

  // Tambahkan ini: Jika period yang dipilih tidak punya evaluation dengan final_score
  const hasEvaluations = await prisma.evaluation.findFirst({
    where: { period_id: periodId, final_score: { not: null } }
  });

  if (!hasEvaluations) {
    return {
      selected_period: selectedPeriod,
      evaluations: { total: 0, data: [] } // Kembalikan data kosong, bukan error
    };
  }

  const periodId = queryParam.period_id
    ? Number(queryParam.period_id)
    : latestPeriod.id;

  const selectedPeriod = await prisma.period.findUnique({
    where: { id: periodId },
  });

  const whereClause = {
    period_id: periodId,
    final_score: { not: null },
  };

  const [total, evaluations] = await prisma.$transaction([
    prisma.evaluation.count({
      where: whereClause,
    }),
    prisma.evaluation.findMany({
      where: whereClause,
      include: {
        employee: true,
        period: true,
        evaluationDetails: {
          include: {
            criteria: true,
          },
        },
      },
      orderBy: {
        rank: "asc",
      },
    }),
  ]);

  const mappedEvaluations = evaluations.map((item) => {
    const criteriaScores = item.evaluationDetails.map((detail) => ({
      criteria: detail.criteria?.name ?? "-",
      group_name: detail.criteria?.group_name ?? "-",
      weight: Number(detail.criteria?.weight ?? 0),
      raw_value: Number(detail.raw_value),
      calculated_score: Number(detail.calculated_score),
    }));

    // =========================
    // GROUP BERDASARKAN GROUP_NAME
    // =========================
    const groupedScores = {};

    criteriaScores.forEach((score) => {
      const groupName = score.group_name;

      if (!groupedScores[groupName]) {
        groupedScores[groupName] = {
          weightedTotal: 0,
          totalWeight: 0,
        };
      }

      groupedScores[groupName].weightedTotal +=
        score.calculated_score * score.weight;

      groupedScores[groupName].totalWeight += score.weight;
    });

    const groupScores = Object.entries(groupedScores).map(
      ([groupName, data]) => {
        const average =
          data.totalWeight > 0
            ? data.weightedTotal / data.totalWeight
            : 0;

        return {
          group_name: groupName,
          average_score: Number(average.toFixed(2)),
          category: getCategory(average),
        };
      }
    );

    return {
      id: item.id,
      employee_name: item.employee?.name ?? "-",
      employee_code: item.employee?.code ?? "-",
      final_score: Number(item.final_score),
      result_note: item.result_note,
      periode: `${item.period.month} ${item.period.year}`,
      rank: item.rank,

      criteria_scores: criteriaScores,

      group_scores: groupScores,
    };
  });

  return {
    selected_period: selectedPeriod,
    evaluations: {
      total,
      data: mappedEvaluations,
    },
  };
};

module.exports = {
  calculate,
  getResults,
};