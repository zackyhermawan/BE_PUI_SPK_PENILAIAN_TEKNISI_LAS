const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('🔄 Memulai seeding data RatingScale...');

  // Kita bersihkan dulu data lama agar tidak terjadi duplikat saat running ulang
  await prisma.ratingScale.deleteMany({});

  const dataScale = [
    // ==========================================
    // CRITERIA ID 1: KEHADIRAN (Benefit)
    // ==========================================
    { criteria_id: 1, min_value: 24, max_value: 999, label: 'Sangat Baik', score: 5 },
    { criteria_id: 1, min_value: 22, max_value: 23, label: 'Baik', score: 4 },
    { criteria_id: 1, min_value: 19, max_value: 21, label: 'Cukup', score: 3 },
    { criteria_id: 1, min_value: 16, max_value: 18, label: 'Kurang', score: 2 },
    { criteria_id: 1, min_value: 0,  max_value: 15, label: 'Sangat Kurang', score: 1 },

    // ==========================================
    // CRITERIA ID 2: KETERLAMBATAN (Cost - Sudah Dibalik)
    // ==========================================
    { criteria_id: 2, min_value: 0,  max_value: 0,  label: 'Sangat Baik', score: 5 },
    { criteria_id: 2, min_value: 0,  max_value: 2,  label: 'Baik', score: 4 },
    { criteria_id: 2, min_value: 2,  max_value: 5,  label: 'Cukup', score: 3 },
    { criteria_id: 2, min_value: 5,  max_value: 8,  label: 'Kurang', score: 2 },
    { criteria_id: 2, min_value: 8,  max_value: 999, label: 'Sangat Kurang', score: 1 },

    // ==========================================
    // CRITERIA ID 3: SISA POTONGAN BESI TERBUANG (Cost - Sudah Dibalik)
    // ==========================================
    { criteria_id: 3, min_value: 0,  max_value: 1,  label: 'Sangat Baik', score: 5 },
    { criteria_id: 3, min_value: 1,  max_value: 3,  label: 'Baik', score: 4 },
    { criteria_id: 3, min_value: 3,  max_value: 5,  label: 'Cukup', score: 3 },
    { criteria_id: 3, min_value: 5,  max_value: 8,  label: 'Kurang', score: 2 },
    { criteria_id: 3, min_value: 8,  max_value: 999, label: 'Sangat Kurang', score: 1 },

    // ==========================================
    // CRITERIA ID 4: JAM KERJA LEMBUR (Cost - Sudah Dibalik)
    // ==========================================
    { criteria_id: 4, min_value: 0,  max_value: 0,  label: 'Sangat Baik', score: 5 },
    { criteria_id: 4, min_value: 0,  max_value: 8,  label: 'Baik', score: 4 },
    { criteria_id: 4, min_value: 8,  max_value: 16, label: 'Cukup', score: 3 },
    { criteria_id: 4, min_value: 16, max_value: 24, label: 'Kurang', score: 2 },
    { criteria_id: 4, min_value: 24, max_value: 999, label: 'Sangat Kurang', score: 1 },

    // ==========================================
    // CRITERIA ID 5: REWORK (Cost - Sudah Dibalik)
    // ==========================================
    { criteria_id: 5, min_value: 0,  max_value:0,  label: 'Sangat Baik', score: 5 },
    { criteria_id: 5, min_value: 1,  max_value: 2,  label: 'Baik', score: 4 },
    { criteria_id: 5, min_value: 3,  max_value: 4,  label: 'Cukup', score: 3 },
    { criteria_id: 5, min_value: 5,  max_value: 6,  label: 'Kurang', score: 2 },
    { criteria_id: 5, min_value: 7,  max_value: 999, label: 'Sangat Kurang', score: 1 },

    // ==========================================
    // CRITERIA ID 6: KOMPLAIN (Cost - Sudah Dibalik)
    // ==========================================
    { criteria_id: 6, min_value: 0,  max_value:0,  label: 'Sangat Baik', score: 5 },
    { criteria_id: 6, min_value: 1,  max_value: 2,  label: 'Baik', score: 4 },
    { criteria_id: 6, min_value: 3,  max_value: 4,  label: 'Cukup', score: 3 },
    { criteria_id: 6, min_value: 5,  max_value: 6,  label: 'Kurang', score: 2 },
    { criteria_id: 6, min_value: 7,  max_value: 999, label: 'Sangat Kurang', score: 1 },
  ];

  // Eksekusi insert data secara massal ke Supabase
  for (const item of dataScale) {
    await prisma.ratingScale.create({
      data: item
    });
  }

  console.log('✅ Seeding RatingScale berhasil disuntikkan ke Supabase!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });