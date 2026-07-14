const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const getDashboard = async (queryParam) => {
  // 1. Cari periode terakhir yang BENAR-BENAR SUDAH SELESAI DIPROSES RANKING-NYA
  const latestPeriod = await prisma.period.findFirst({
    where: {
      status: 'closed',
    },
    orderBy: [
      {createdAt: 'desc'}, // Urutan berdasarkan waktu dibuat, yang terbaru dulu
    ]
  });

  // Jika sistem benar-benar baru dan belum pernah ada komputasi SPK yang selesai
  if (!latestPeriod) {
    const totalEmp = await prisma.employee.count();
    const activeEmp = await prisma.employee.count({ where: { status: 'active' } });
    
    return {
      success: true,
      selected_period: null,
      cards: {
        total_employee: totalEmp,
        average_score: 0,
        need_attention: 0,
        active_employee: activeEmp
      },
      top_performers: [],
      charts: {
        doughnut: [],
        line: []
      }
    };
  }

  // Jika admin memilih filter di UI, gunakan itu. Jika tidak, gunakan default periode terproses terakhir.
  const periodId = queryParam.period_id ? Number(queryParam.period_id) : latestPeriod.id;

  // 2. Hitung metrics dasar untuk Cards
  const totalEmployee = await prisma.employee.count();
  const activeEmployee = await prisma.employee.count({ where: { status: 'active' } });

  // Rata-rata nilai evaluasi pada periode terpilih (final_score > 0)
  const avgAggregate = await prisma.evaluation.aggregate({
    where: {
      period_id: periodId,
      final_score: { gt: 0 }
    },
    _avg: {
      final_score: true
    }
  });
  const avgScore = avgAggregate._avg.final_score ? Number(avgAggregate._avg.final_score.toFixed(4)) : 0;

  // Karyawan butuh perhatian (Nilai di bawah 0.4 dan rank-nya valid)
  const needAttention = await prisma.evaluation.count({
    where: {
      period_id: periodId,
      rank: { gt: 0, not: null },
      final_score: { lt: 0.4 }
    }
  });

  // 3. Top Performers (Rank 1-3 asli hasil SPK) beserta data relasi Employee & User
  const topPerformersData = await prisma.evaluation.findMany({
    where: {
      period_id: periodId,
      final_score: { not: null },
      rank: { gt: 0 }
    },
    include: {
      employee: {
        include: {
          user: true
        }
      }
    },
    orderBy: { rank: 'asc' },
    take: 3
  });

  const topPerformers = topPerformersData.map(item => ({
    id: item.id,
    employee_id: item.employee_id,
    period_id: item.period_id,
    final_score: Number(item.final_score),
    rank: item.rank,
    result_note: item.result_note,
    employee: {
      id: item.employee?.id,
      code: item.employee?.code,
      name: item.employee?.user?.name || item.employee?.name || 'Karyawan'
    }
  }));

  // 4. Distribusi Doughnut Chart (Group By result_note)
  const distributionData = await prisma.evaluation.groupBy({
    by: ['result_note'],
    where: {
      period_id: periodId,
      rank: { gt: 0, not: null },
      result_note: { not: null }
    },
    _count: {
      _all: true
    }
  });

  const distribution = distributionData.map(item => ({
    result_note: item.result_note,
    total: item._count._all
  }));

  // 5. Trend Line Chart menggunakan Raw Query (Agregasi AVG Lintas Tabel & Urutan Chronological)
  // Query ini mengambil 6 periode terakhir secara descending, kemudian di JS di-reverse agar runtut maju di chart.
  // 5. Trend Line Chart - Cara Simpel Menggunakan Prisma ORM Murni
  const trendPeriods = await prisma.period.findMany({
    where: {
      evaluation: {
        some: {
          final_score: { gt: 0, not: null },
          rank: { not: null }
        }
      }
    },
    include: {
      evaluation: {
        where: {
          final_score: { gt: 0, not: null },
          rank: { not: null }
        },
        select: {
          final_score: true
        }
      }
    },
    orderBy: [
      { year: 'desc' },
      {createdAt: "desc"}
    ],
    take: 12
  });

  // Hitung rata-rata menggunakan JavaScript map & reduce
  const trend = trendPeriods.map(period => {
    const totalScore = period.evaluation.reduce((sum, evalItem) => sum + Number(evalItem.final_score), 0);
    const avg = period.evaluation.length > 0 ? totalScore / period.evaluation.length : 0;

    return {
      month: period.month,
      year: period.year,
      avg: Number(avg.toFixed(4)) // Bulatkan 4 angka di belakang koma
    };
  }).reverse(); // Balik urutan agar runtut maju di grafik UI

  return {
    success: true,
    selected_period: periodId,
    cards: {
      total_employee: totalEmployee,
      average_score: avgScore,
      need_attention: needAttention,
      active_employee: activeEmployee
    },
    top_performers: topPerformers,
    charts: {
      doughnut: distribution,
      line: trend
    }
  };
};

const getEmployeeDashboard = async (userId) => {
  const targetUserId = Number(userId);

  // Mengambil data employee beserta relasi user
  const employee = await prisma.employee.findFirst({
    where: { user_id: targetUserId },
    include: { user: true },
  });

  if (!employee) return null;

  // 1. Ambil evaluasi terbaru yang SUDAH DIPROSES
  const latest = await prisma.evaluation.findFirst({
    where: {
      employee_id: employee.id,
      final_score: { not: null, gt: 0 },
      rank: { not: null, gt: 0 },
    },
    include: { period: true },
    orderBy: { period_id: 'desc' },
  });

  if (!latest) {
    return {
      period_name: "Belum ada periode terproses",
      score: 0,
      avg_score: 0,
      rank: 0,
      status: "Belum ada data",
      criteria_scores: {},
      trend: [],
      top_3: [],
      my_rank: null,
    };
  }

  const periodName = latest.period 
    ? (latest.period.name ?? `Periode ${latest.period.month}-${latest.period.year}`) 
    : "Periode Terakhir";

  // 2. Ambil kriteria berdasarkan ID evaluasi terakhir
  const details = await prisma.evaluationdetail.findMany({
    where: { evaluation_id: latest.id },
    select: {
      criteria: { select: { name: true } },
      calculated_score: true, // Field baru sesuai skema
    },
  });

  const criteriaScores = {};
  details.forEach((item) => {
    if (item.criteria && item.calculated_score) {
      const scoreVal = Number(item.calculated_score);
      let label = 'Tidak Diketahui';

      // Logika pengelompokan skor 1.00 - 5.00
      if (scoreVal >= 4.5) label = 'Sangat Tinggi';
      else if (scoreVal >= 3.5) label = 'Tinggi';
      else if (scoreVal >= 2.5) label = 'Cukup';
      else if (scoreVal >= 1.5) label = 'Rendah';
      else label = 'Sangat Rendah';

      criteriaScores[item.criteria.name] = label;
    }
  });

  // 3. Ambil data Trend Nilai (maksimal 6 periode ke belakang)
  const trendEvaluations = await prisma.evaluation.findMany({
    where: {
      employee_id: employee.id,
      final_score: { not: null, gt: 0 },
    },
    orderBy: { period_id: 'asc' },
    take: 6,
    select: { final_score: true },
  });
  const trend = trendEvaluations.map((ev) => Number(ev.final_score));

  // 4. Hitung Rata-rata Nilai Karyawan
  const aggregate = await prisma.evaluation.aggregate({
    where: {
      employee_id: employee.id,
      final_score: { not: null, gt: 0 },
    },
    _avg: { final_score: true },
  });
  const avgScore = aggregate._avg.final_score ? Number(aggregate._avg.final_score.toFixed(4)) : 0;

  // 5. Ambil data TOP 3 Karyawan pada periode yang sama
  const top3Evaluations = await prisma.evaluation.findMany({
    where: {
      period_id: latest.period_id,
      final_score: { not: null },
      rank: { gt: 0 },
    },
    include: {
      employee: { include: { user: true } },
    },
    orderBy: { rank: 'asc' },
    take: 3,
  });

  const top3 = top3Evaluations.map((rankItem) => ({
    rank: rankItem.rank,
    name: rankItem.employee?.user?.name ?? rankItem.employee?.name ?? 'Karyawan',
    score: Number(rankItem.final_score),
  }));

  // 6. Data Ranking Karyawan
  const myName = employee.user?.name ?? employee.name ?? 'Saya';

  return {
    period_name: periodName,
    score: Number(latest.final_score),
    avg_score: avgScore,
    rank: latest.rank,
    status: latest.result_note ?? "-",
    criteria_scores: criteriaScores,
    trend: trend,
    top_3: top3,
    my_rank: {
      rank: latest.rank,
      name: myName,
      score: Number(latest.final_score),
    },
  };
};

module.exports = {
    getDashboard,
    getEmployeeDashboard,
};