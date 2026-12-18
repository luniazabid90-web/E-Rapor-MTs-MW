import type {
  ClassRoom,
  GradeRecord,
  KokurikulerAssessment,
  KokurikulerLevel,
  KokurikulerProgram,
  MadrasahProfile,
  RaporDatabase,
  Student,
  StudentSemesterReport,
  Subject,
  TahfidzRecord,
} from '../types/rapor';
import {
  calculateFinalScore,
  makeGradeKey,
  makeStudentSemesterKey,
} from '../utils/raporLogic';

const DEFAULT_PROFILE: MadrasahProfile = {
  namaMadrasah: 'MTs Terpadu Al-Hikmah Nusantara',
  nsm: '121233210042',
  npsn: '20364215',
  alamat: 'Jl. Pendidikan Islam No. 48, Pedurungan',
  kelurahan: 'Tlogomulyo',
  kecamatan: 'Pedurungan',
  kabupatenKota: 'Kota Semarang',
  provinsi: 'Jawa Tengah',
  kodePos: '50195',
  telepon: '(024) 76724215',
  email: 'tatausaha@mtsalhikmah-nusantara.sch.id',
  website: 'mtsalhikmah-nusantara.sch.id',
  kepalaMadrasah: 'Dr. H. Ahmad Fauzan, M.Pd.I.',
  nipKepala: '197405122003121004',
  tahunPelajaran: '2026/2027',
  semester: 'Ganjil',
  jenisRapor: 'STS',
  hitungNilaiSts: 'sts_dan_sumatif',
  tanggalRapor: '2026-12-19',
  tempatRapor: 'Semarang',
  kurikulum: 'Kurikulum Madrasah KMA 1503 Tahun 2025 (Pembelajaran Mendalam & Berbasis Cinta)',
  bobotNilai: {
    sumatif: 50,
    sts: 25,
    sas: 25,
  },
};

const DEFAULT_CLASSES: ClassRoom[] = [
  {
    id: 'cls-7a',
    name: 'VII-A',
    level: 7,
    fase: 'D',
    waliKelas: 'Ust. Muhammad Ridwan, S.Pd.I.',
    nipWaliKelas: '198604182015031002',
  },
  {
    id: 'cls-7b',
    name: 'VII-B',
    level: 7,
    fase: 'D',
    waliKelas: 'Siti Rahmawati, S.Pd.',
    nipWaliKelas: '199008222019032007',
  },
  {
    id: 'cls-8a',
    name: 'VIII-A',
    level: 8,
    fase: 'D',
    waliKelas: 'Hendra Wijaya, M.Pd.',
    nipWaliKelas: '198311052011011005',
  },
  {
    id: 'cls-9a',
    name: 'IX-A',
    level: 9,
    fase: 'D',
    waliKelas: 'Dra. Hj. Nurul Hidayah',
    nipWaliKelas: '197802142006042009',
  },
];

export const DEFAULT_SUBJECTS_KMA1503: Subject[] = [
  // Kelompok A: Pendidikan Agama Islam & Bahasa Arab (Khas Madrasah)
  {
    id: 'mapel-qh',
    code: 'QH',
    name: "Al-Qur'an Hadis",
    group: 'A',
    kktp: 75,
    guruPengampu: 'Ust. Abdul Karim, Lc.',
    jpPerMinggu: 2,
    tujuanPembelajaran: [
      "membaca dan menganalisis hukum tajwid mad serta kandungan ayat Al-Qur'an tentang ketaatan dan kasih sayang",
      'menghafal serta mengaitkan hadis tentang semangat menuntut ilmu dalam kehidupan sehari-hari',
    ],
  },
  {
    id: 'mapel-aa',
    code: 'AA',
    name: 'Akidah Akhlak',
    group: 'A',
    kktp: 75,
    guruPengampu: 'Ust. Muhammad Ridwan, S.Pd.I.',
    jpPerMinggu: 2,
    tujuanPembelajaran: [
      'memahami dasar akidah Islam, sifat wajib Allah, dan nilai Panca Cinta dalam akhlak terpuji',
      'membiasakan adab islami kepada orang tua, guru, dan sesama teman di lingkungan madrasah',
    ],
  },
  {
    id: 'mapel-fq',
    code: 'FQ',
    name: 'Fikih',
    group: 'A',
    kktp: 75,
    guruPengampu: 'Ust. Syamsul Arifin, M.Ag.',
    jpPerMinggu: 2,
    tujuanPembelajaran: [
      'mempraktikkan ketentuan thaharah, salat fardu berjamaah, dan sujud sahwi sesuai tuntunan syariat',
      'menganalisis hikmah ibadah zakat, puasa, serta muamalah dasar secara tepat',
    ],
  },
  {
    id: 'mapel-ski',
    code: 'SKI',
    name: 'Sejarah Kebudayaan Islam',
    group: 'A',
    kktp: 75,
    guruPengampu: 'Ustzh. Laila Fitriani, S.Ag.',
    jpPerMinggu: 2,
    tujuanPembelajaran: [
      'menganalisis strategi dakwah Rasulullah saw. dan perkembangan peradaban Islam klasik secara kritis',
      'mengambil ibrah keteladanan para tokoh ilmuwan muslim untuk membangun peradaban masa kini',
    ],
  },
  {
    id: 'mapel-ba',
    code: 'BAR',
    name: 'Bahasa Arab',
    group: 'A',
    kktp: 73,
    guruPengampu: 'Ust. Abdul Karim, Lc.',
    jpPerMinggu: 3,
    tujuanPembelajaran: [
      'memahami kosakata (mufradat) dan struktur kalimat sederhana (jumlah ismiyah) dalam dialog sehari-hari',
      'menyusun paragraf pendek dan bercakap sederhana menggunakan bahasa Arab fusha dengan percaya diri',
    ],
  },

  // Kelompok B: Mata Pelajaran Umum (KMA 1503 Tahun 2025 Fase D)
  {
    id: 'mapel-pp',
    code: 'PP',
    name: 'Pendidikan Pancasila',
    group: 'B',
    kktp: 75,
    guruPengampu: 'Dedi Kurniawan, S.Pd.',
    jpPerMinggu: 3,
    tujuanPembelajaran: [
      'menganalisis sejarah perumusan Pancasila, norma hukum, serta nilai kebinekaan di Indonesia',
      'menunjukkan sikap gotong royong dan kepatuhan terhadap tata tertib dalam kehidupan bermasyarakat',
    ],
  },
  {
    id: 'mapel-bind',
    code: 'BIN',
    name: 'Bahasa Indonesia',
    group: 'B',
    kktp: 75,
    guruPengampu: 'Siti Rahmawati, S.Pd.',
    jpPerMinggu: 6,
    tujuanPembelajaran: [
      'menelaah struktur dan kaidah kebahasaan teks deskripsi, narasi, eksposisi, dan prosedur secara mendalam',
      'menyajikan gagasan tertulis dan lisan secara runtut, santun, dan efektif sesuai kaidah PUEBI',
    ],
  },
  {
    id: 'mapel-mtk',
    code: 'MTK',
    name: 'Matematika',
    group: 'B',
    kktp: 72,
    guruPengampu: 'Hendra Wijaya, M.Pd.',
    jpPerMinggu: 5,
    tujuanPembelajaran: [
      'menyelesaikan operasi bilangan bulat, bentuk aljabar, serta persamaan linear satu variabel dengan penalaran logis',
      'memecahkan masalah kontekstual menggunakan konsep perbandingan, geometri bangun datar, dan statistika',
    ],
  },
  {
    id: 'mapel-ipa',
    code: 'IPA',
    name: 'Ilmu Pengetahuan Alam',
    group: 'B',
    kktp: 74,
    guruPengampu: 'Dra. Hj. Nurul Hidayah',
    jpPerMinggu: 5,
    tujuanPembelajaran: [
      'melakukan pengukuran besaran fisika serta mengklasifikasikan zat dan makhluk hidup melalui inkuiri ilmiah',
      'merancang percobaan sederhana tentang kalor, ekosistem, dan sistem organ secara sistematis',
    ],
  },
  {
    id: 'mapel-ips',
    code: 'IPS',
    name: 'Ilmu Pengetahuan Sosial',
    group: 'B',
    kktp: 75,
    guruPengampu: 'Rina Kusuma, S.Pd.',
    jpPerMinggu: 4,
    tujuanPembelajaran: [
      'menganalisis kondisi geografis Indonesia, interaksi sosial, serta dinamika kegiatan ekonomi masyarakat',
      'mengevaluasi pelestarian lingkungan dan kewirausahaan lokal berbasis kearifan masyarakat',
    ],
  },
  {
    id: 'mapel-bing',
    code: 'BIG',
    name: 'Bahasa Inggris',
    group: 'B',
    kktp: 74,
    guruPengampu: 'Nadia Puspitasari, S.Pd.',
    jpPerMinggu: 4,
    tujuanPembelajaran: [
      'memahami teks deskriptif dan percakapan interpersonal terkait identitas diri, hobi, dan aktivitas harian',
      'menulis dan mempresentasikan informasi sederhana dalam bahasa Inggris dengan pelafalan yang jelas',
    ],
  },
  {
    id: 'mapel-pjok',
    code: 'PJK',
    name: 'PJOK',
    group: 'B',
    kktp: 76,
    guruPengampu: 'Agus Setiawan, S.Or.',
    jpPerMinggu: 3,
    tujuanPembelajaran: [
      'mempraktikkan variasi gerak spesifik permainan bola besar, atletik, dan kebugaran jasmani',
      'menerapkan pola hidup sehat, sportivitas, dan keselamatan diri dalam aktivitas fisik',
    ],
  },
  {
    id: 'mapel-inf',
    code: 'INF',
    name: 'Informatika',
    group: 'B',
    kktp: 75,
    guruPengampu: 'Fajar Pratama, S.Kom.',
    jpPerMinggu: 2,
    tujuanPembelajaran: [
      'menerapkan berpikir komputasional, pengolah dokumen/angka, dan keamanan literasi digital',
      'merancang algoritma pemecahan masalah sederhana serta etika bermedia sosial yang bertanggung jawab',
    ],
  },
  {
    id: 'mapel-sbd',
    code: 'SBD',
    name: 'Seni Budaya',
    group: 'B',
    kktp: 75,
    guruPengampu: 'Dewi Anggraini, S.Sn.',
    jpPerMinggu: 2,
    tujuanPembelajaran: [
      'mengapresiasi ragam seni rupa Nusantara, kaligrafi Islam, dan seni musik daerah secara ekspresif',
      'menampilkan karya seni rupa dan musik tradisional dengan teknik yang rapi dan bernilai estetis',
    ],
  },

  // Kelompok C: Muatan Lokal & Tambahan Terpadu (Sesuai Struktur Madrasah)
  {
    id: 'mapel-prk',
    code: 'PRK',
    name: 'Prakarya (Mulok)',
    group: 'C',
    kktp: 75,
    guruPengampu: 'Sri Wahyuni, S.Pd.',
    jpPerMinggu: 2,
    tujuanPembelajaran: [
      'merancang dan membuat produk kerajinan bahan alam serta pengolahan pangan lokal bernilai guna',
      'mempraktikkan teknik rekayasa sederhana dan penyajian produk prakarya secara kreatif dan rapi',
    ],
  },
  {
    id: 'mapel-bjw',
    code: 'BJW',
    name: 'Bahasa Jawa (Mulok)',
    group: 'C',
    kktp: 75,
    guruPengampu: 'Bambang Sutrisno, S.Pd.',
    jpPerMinggu: 2,
    tujuanPembelajaran: [
      'menerapkan unggah-ungguh basa Jawa (ngoko dan krama) secara santun dalam interaksi keluarga dan madrasah',
      'membaca, menulis aksara Jawa dasar, serta mengapresiasi teks narasi dan geguritan budaya Jawa',
    ],
  },
  {
    id: 'mapel-asw',
    code: 'ASW',
    name: 'Aswaja (Ke-NU-an)',
    group: 'C',
    kktp: 76,
    guruPengampu: 'KH. M. Shodiqul Amin, M.Ag.',
    jpPerMinggu: 2,
    tujuanPembelajaran: [
      "memahami prinsip ajaran Ahlussunnah wal Jama'ah an-Nahdliyah (tawassuth, tawazun, tasamuh, dan i'tidal)",
      'mengamalkan tradisi ibadah amaliyah an-Nahdliyah dan meneladani sejarah perjuangan ulama Nahdlatul Ulama',
    ],
  },
  {
    id: 'mapel-tahfidz',
    code: 'THF',
    name: "Tahfidz Al-Qur'an (Tambahan)",
    group: 'C',
    kktp: 78,
    guruPengampu: 'Ust. Hafidz Al-Mubarok, S.Q.',
    jpPerMinggu: 4,
    isTahfidz: true,
    tujuanPembelajaran: [
      "menghafal target juz Al-Qur'an sesuai jenjang dengan kelancaran murajaah yang terjaga",
      'melafalkan ayat dengan kaidah tajwid, makharijul huruf, dan adab tilawah yang benar',
    ],
  },
];

const DEFAULT_STUDENTS: Student[] = [
  // Kelas VII-A
  {
    id: 'std-7a-01',
    nis: '262707001',
    nisn: '0134829101',
    nama: 'Ahmad Fauzi Ramadhan',
    jenisKelamin: 'L',
    tempatLahir: 'Semarang',
    tanggalLahir: '2014-03-14',
    agama: 'Islam',
    classId: 'cls-7a',
    namaAyah: 'Budi Santoso',
    namaIbu: 'Aminah Suryani',
    alamat: 'Jl. Tlogomulyo Raya No. 12, Pedurungan, Semarang',
    teleponWali: '081223450011',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-7a-02',
    nis: '262707002',
    nisn: '0134829102',
    nama: 'Aisyah Putri Azzahra',
    jenisKelamin: 'P',
    tempatLahir: 'Demak',
    tanggalLahir: '2014-05-22',
    agama: 'Islam',
    classId: 'cls-7a',
    namaAyah: 'H. Rahmat Hidayat',
    namaIbu: 'Siti Khodijah',
    alamat: 'Perum Graha Pedurungan Blok C4, Semarang',
    teleponWali: '081322119902',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-7a-03',
    nis: '262707003',
    nisn: '0134829103',
    nama: 'Muhammad Farhan Hakim',
    jenisKelamin: 'L',
    tempatLahir: 'Semarang',
    tanggalLahir: '2013-11-08',
    agama: 'Islam',
    classId: 'cls-7a',
    namaAyah: 'Dadan Supriatna',
    namaIbu: 'Lilis Marlina',
    alamat: 'Jl. Wolter Monginsidi No. 27, Semarang',
    teleponWali: '085220198831',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-7a-04',
    nis: '262707004',
    nisn: '0134829104',
    nama: 'Nabila Khairunnisa',
    jenisKelamin: 'P',
    tempatLahir: 'Kudus',
    tanggalLahir: '2014-01-19',
    agama: 'Islam',
    classId: 'cls-7a',
    namaAyah: 'Irfan Maulana',
    namaIbu: 'Dewi Lestari',
    alamat: 'Perum Plamongan Indah Blok F11, Semarang',
    teleponWali: '081910293844',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-7a-05',
    nis: '262707005',
    nisn: '0134829105',
    nama: 'Rizky Pratama Nugraha',
    jenisKelamin: 'L',
    tempatLahir: 'Kendal',
    tanggalLahir: '2014-07-03',
    agama: 'Islam',
    classId: 'cls-7a',
    namaAyah: 'Aep Saefulloh',
    namaIbu: 'Yulianti',
    alamat: 'Jl. Majapahit KM 9, Semarang',
    teleponWali: '082115678905',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  // Kelas VII-B
  {
    id: 'std-7b-01',
    nis: '262707006',
    nisn: '0134829106',
    nama: 'Fatimah Az-Zahra',
    jenisKelamin: 'P',
    tempatLahir: 'Semarang',
    tanggalLahir: '2014-02-27',
    agama: 'Islam',
    classId: 'cls-7b',
    namaAyah: 'Yusuf Mansur',
    namaIbu: 'Nurhayati',
    alamat: 'Jl. Palebon Raya No. 8, Semarang',
    teleponWali: '081224466881',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-7b-02',
    nis: '262707007',
    nisn: '0134829107',
    nama: 'Salman Al-Farisi',
    jenisKelamin: 'L',
    tempatLahir: 'Jepara',
    tanggalLahir: '2014-04-11',
    agama: 'Islam',
    classId: 'cls-7b',
    namaAyah: 'Endang Kusnadi',
    namaIbu: 'Tuti Alawiyah',
    alamat: 'Jl. Ketileng Asri No. 19, Semarang',
    teleponWali: '085624113302',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-7b-03',
    nis: '262707008',
    nisn: '0134829108',
    nama: 'Salsabila Oktaviani',
    jenisKelamin: 'P',
    tempatLahir: 'Semarang',
    tanggalLahir: '2013-10-25',
    agama: 'Islam',
    classId: 'cls-7b',
    namaAyah: 'Heri Susanto',
    namaIbu: 'Widiawati',
    alamat: 'Komp. Griya Sendangmulyo Blok B9',
    teleponWali: '081320987654',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-7b-04',
    nis: '262707009',
    nisn: '0134829109',
    nama: 'Zaidan Al-Ghifari',
    jenisKelamin: 'L',
    tempatLahir: 'Semarang',
    tanggalLahir: '2014-06-18',
    agama: 'Islam',
    classId: 'cls-7b',
    namaAyah: 'Cecep Suryana',
    namaIbu: 'Euis Komariah',
    alamat: 'Jl. Soekarno Hatta No. 120, Semarang',
    teleponWali: '087822334455',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  // Kelas VIII-A
  {
    id: 'std-8a-01',
    nis: '252608001',
    nisn: '0124829201',
    nama: 'Hafizah Nurul Aini',
    jenisKelamin: 'P',
    tempatLahir: 'Semarang',
    tanggalLahir: '2013-01-12',
    agama: 'Islam',
    classId: 'cls-8a',
    namaAyah: 'Drs. Wahyu Hidayat',
    namaIbu: 'Mulyani',
    alamat: 'Komp. Tlogosari Indah Blok D3, Semarang',
    teleponWali: '081221908761',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-8a-02',
    nis: '252608002',
    nisn: '0124829202',
    nama: 'Ibrahim Malik Al-Rasyid',
    jenisKelamin: 'L',
    tempatLahir: 'Pati',
    tanggalLahir: '2013-03-29',
    agama: 'Islam',
    classId: 'cls-8a',
    namaAyah: 'M. Sholeh',
    namaIbu: 'Halimah',
    alamat: 'Jl. Raya Genuk No. 54, Semarang',
    teleponWali: '082128889912',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-8a-03',
    nis: '252608003',
    nisn: '0124829203',
    nama: 'Kayla Syifa Salsabila',
    jenisKelamin: 'P',
    tempatLahir: 'Semarang',
    tanggalLahir: '2012-12-04',
    agama: 'Islam',
    classId: 'cls-8a',
    namaAyah: 'Taufik Rahman',
    namaIbu: 'Nani Suryani',
    alamat: 'Perum Bukit Kencana Blok E7, Tembalang',
    teleponWali: '085222345613',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-8a-04',
    nis: '252608004',
    nisn: '0124829204',
    nama: 'Raffi Ahmad Maulana',
    jenisKelamin: 'L',
    tempatLahir: 'Semarang',
    tanggalLahir: '2013-05-15',
    agama: 'Islam',
    classId: 'cls-8a',
    namaAyah: 'Ujang Rohman',
    namaIbu: 'Imas Masitoh',
    alamat: 'Jl. Fatmawati No. 31, Semarang',
    teleponWali: '081394556614',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  // Kelas IX-A
  {
    id: 'std-9a-01',
    nis: '242509001',
    nisn: '0114829301',
    nama: 'Lutfia Rahma Dani',
    jenisKelamin: 'P',
    tempatLahir: 'Semarang',
    tanggalLahir: '2012-02-09',
    agama: 'Islam',
    classId: 'cls-9a',
    namaAyah: 'H. Agus Salim',
    namaIbu: 'Hj. Rina Marlina',
    alamat: 'Jl. Kedungmundu Raya No. 18, Semarang',
    teleponWali: '081122334401',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-9a-02',
    nis: '242509002',
    nisn: '0114829302',
    nama: 'Muhammad Ikhsan Kamil',
    jenisKelamin: 'L',
    tempatLahir: 'Pekalongan',
    tanggalLahir: '2011-09-21',
    agama: 'Islam',
    classId: 'cls-9a',
    namaAyah: 'Ahmad Syarif',
    namaIbu: 'Siti Rohmah',
    alamat: 'Komp. Bumi Wanamukti Blok G12, Semarang',
    teleponWali: '081321112202',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
  {
    id: 'std-9a-03',
    nis: '242509003',
    nisn: '0114829303',
    nama: 'Zahra Amelia Putri',
    jenisKelamin: 'P',
    tempatLahir: 'Semarang',
    tanggalLahir: '2012-04-30',
    agama: 'Islam',
    classId: 'cls-9a',
    namaAyah: 'Deni Kurnia',
    namaIbu: 'Fitri Handayani',
    alamat: 'Jl. Raya Mranggen No. 115, Demak',
    teleponWali: '085722990003',
    updatedAt: '2026-12-10T08:00:00.000Z',
  },
];

export const DEFAULT_KOKURIKULER_PROGRAMS: KokurikulerProgram[] = [
  {
    id: 'koku-2026-1',
    judul: 'Madrasah Hijau & Wirausaha Santri Berbasis Cinta',
    tema: 'Kokurikuler Lintas Disiplin — Ekologi & Kemandirian Santri (KMA 1503/2025)',
    deskripsi:
      'Kegiatan kokurikuler kolaboratif lintas mata pelajaran untuk menumbuhkan kepedulian ekologis, inovasi pengolahan limbah organik, dan etika muamalah berlandaskan Panca Cinta serta 8 Dimensi Profil Lulusan.',
    indicators: [
      {
        id: 'dim-1',
        dimensi: 'Keimanan dan Ketakwaan kepada Tuhan YME',
        pancaCinta: 'Cinta Allah SWT dan Rasul-Nya',
        targetCapaian:
          'Menjaga kebersihan dan kelestarian alam madrasah sebagai wujud ibadah dan amanah khalifah di bumi.',
        aktifSemesterIni: true,
      },
      {
        id: 'dim-2',
        dimensi: 'Kolaborasi',
        pancaCinta: 'Cinta Diri dan Sesama Manusia',
        targetCapaian:
          'Bekerja sama dengan empati, musyawarah santun, dan berbagi peran secara adil dalam kelompok lintas kelas.',
        aktifSemesterIni: true,
      },
      {
        id: 'dim-3',
        dimensi: 'Kreativitas',
        pancaCinta: 'Cinta Lingkungan',
        targetCapaian:
          'Merancang produk daur ulang ramah lingkungan dan kompos organik yang bermanfaat bagi warga madrasah.',
        aktifSemesterIni: true,
      },
      {
        id: 'dim-4',
        dimensi: 'Penalaran Kritis',
        pancaCinta: 'Cinta Ilmu',
        targetCapaian:
          'Menganalisis data volume sampah harian dan mengevaluasi solusi pengurangan plastik secara objektif.',
        aktifSemesterIni: false,
      },
      {
        id: 'dim-5',
        dimensi: 'Kewargaan',
        pancaCinta: 'Cinta Tanah Air',
        targetCapaian:
          'Menghargai kearifan lokal Nusantara dan menjaga fasilitas umum madrasah serta lingkungan sekitar.',
        aktifSemesterIni: false,
      },
      {
        id: 'dim-6',
        dimensi: 'Kemandirian',
        pancaCinta: 'Cinta Diri dan Sesama Manusia',
        targetCapaian:
          'Bertanggung jawab atas tugas harian, jadwal piket ekologi, dan refleksi belajar secara mandiri.',
        aktifSemesterIni: false,
      },
      {
        id: 'dim-7',
        dimensi: 'Kesehatan',
        pancaCinta: 'Cinta Lingkungan',
        targetCapaian:
          'Menerapkan perilaku hidup bersih dan sehat (PHBS) serta pengelolaan kantin sehat minim plastik.',
        aktifSemesterIni: false,
      },
      {
        id: 'dim-8',
        dimensi: 'Komunikasi',
        pancaCinta: 'Cinta Ilmu',
        targetCapaian:
          'Mempresentasikan hasil proyek kokurikuler secara santun, runtut, dan persuasif di hadapan warga madrasah.',
        aktifSemesterIni: false,
      },
    ],
  },
];

function seededScore(studentIdx: number, subjectIdx: number, baseBias: number, offset: number): number {
  const wave = ((studentIdx * 17 + subjectIdx * 13 + offset * 7) % 15) - 6;
  return Math.max(64, Math.min(97, Math.round(baseBias + wave)));
}

export function createSeedDatabase(): RaporDatabase {
  const tahun = DEFAULT_PROFILE.tahunPelajaran;
  const semester = DEFAULT_PROFILE.semester;
  const weights = DEFAULT_PROFILE.bobotNilai;
  const now = '2026-12-15T09:30:00.000Z';

  const grades: Record<string, GradeRecord> = {};
  const tahfidz: Record<string, TahfidzRecord> = {};
  const kokurikulerAssessments: Record<string, KokurikulerAssessment> = {};
  const semesterReports: Record<string, StudentSemesterReport> = {};

  const studentBiases = [
    87, 92, 81, 89, 73,
    90, 82, 85, 76,
    91, 84, 88, 79,
    93, 86, 89,
  ];

  const tahfidzTargets: Record<number, string> = {
    7: 'Juz 30 (An-Naba s.d. An-Nas)',
    8: 'Juz 30 & Juz 29 (Al-Mulk s.d. Al-Mursalat)',
    9: 'Juz 30, Juz 29, & Juz 28 (Al-Mujadilah s.d. At-Tahrim)',
  };

  const tahfidzSurahs = [
    'QS. An-Naba ayat 1–40 (Mutqin)',
    "QS. An-Nazi'at ayat 1–46 (Mutqin)",
    'QS. Abasa ayat 1–42 (Lancar)',
    'QS. At-Takwir & Al-Infitar',
    'QS. Al-Muthaffifin ayat 1–36',
    'QS. Al-Mulk ayat 1–30 (Mutqin)',
    'QS. Al-Qalam ayat 1–52',
    'QS. Al-Haqqah ayat 1–52',
    'QS. Al-Mujadilah & Al-Hasyr',
  ];

  DEFAULT_STUDENTS.forEach((student, sIdx) => {
    const cls = DEFAULT_CLASSES.find((c) => c.id === student.classId);
    const level = cls?.level ?? 7;
    const base = studentBiases[sIdx] ?? 84;

    DEFAULT_SUBJECTS_KMA1503.forEach((subject, subIdx) => {
      if (student.id === 'std-7b-04' && subIdx >= 17) {
        return;
      }

      const s1 = seededScore(sIdx, subIdx, base, 1);
      const s2 = seededScore(sIdx, subIdx, base, 2);
      const s3 = seededScore(sIdx, subIdx, base, 3);
      const sts = seededScore(sIdx, subIdx, base - 1, 4);
      const sas = seededScore(sIdx, subIdx, base + 1, 5);
      const nilaiAkhir = calculateFinalScore(
        { sumatif1: s1, sumatif2: s2, sumatif3: s3, sts, sas },
        weights
      );
      const key = makeGradeKey(tahun, semester, student.id, subject.id);

      grades[key] = {
        id: key,
        studentId: student.id,
        subjectId: subject.id,
        semester,
        tahunPelajaran: tahun,
        sumatif1: s1,
        sumatif2: s2,
        sumatif3: s3,
        sts,
        sas,
        nilaiAkhir,
        deskripsiManual: '',
        gunakanDeskripsiOtomatis: true,
        updatedAt: now,
      };
    });

    const semKey = makeStudentSemesterKey(tahun, semester, student.id);

    tahfidz[semKey] = {
      id: semKey,
      studentId: student.id,
      semester,
      tahunPelajaran: tahun,
      targetJuz: tahfidzTargets[level],
      capaianJuz:
        level === 7
          ? '1 Juz (Juz 30)'
          : level === 8
          ? '1,5 Juz (Juz 30 & 29)'
          : '2,5 Juz (Juz 30, 29, 28)',
      surahTerakhir: tahfidzSurahs[(sIdx + level) % tahfidzSurahs.length],
      kelancaran: Math.min(96, base + 2),
      tajwid: Math.min(95, base),
      makhraj: Math.min(95, base - 1),
      catatanPembimbing:
        base >= 88
          ? 'Hafalan mutqin, bacaan tartil, dan konsisten dalam setoran murajaah harian.'
          : base >= 78
          ? 'Setoran hafalan berjalan baik; tingkatkan murajaah mandiri untuk memperkuat kelancaran.'
          : 'Perlu pendampingan rutin pada panjang-pendek mad dan kelancaran sambungan ayat.',
      updatedAt: now,
    };

    const ratingHigh: KokurikulerLevel = base >= 88 ? 'SB' : 'BSH';
    const ratingMid: KokurikulerLevel = base >= 80 ? 'BSH' : 'MB';

    kokurikulerAssessments[semKey] = {
      id: semKey,
      studentId: student.id,
      semester,
      tahunPelajaran: tahun,
      programId: 'koku-2026-1',
      ratings: {
        'dim-1': ratingHigh,
        'dim-2': ratingHigh,
        'dim-3': ratingMid,
        'dim-4': ratingMid,
        'dim-5': 'BSH',
        'dim-6': ratingMid,
        'dim-7': 'BSH',
        'dim-8': ratingMid,
      },
      deskripsiCapaian: '',
      gunakanDeskripsiOtomatis: true,
      updatedAt: now,
    };

    const ekskulPool = [
      {
        nama: 'Pramuka (Wajib)',
        predikat: 'Sangat Baik' as const,
        keterangan:
          'Aktif dalam latihan kepramukaan dan disiplin mengikuti kegiatan perkemahan madrasah.',
      },
      {
        nama: 'Tahfidz & Tilawah',
        predikat: 'Sangat Baik' as const,
        keterangan: 'Konsisten mengikuti pembinaan qiraah dan setoran tahfidz pekanan.',
      },
      {
        nama: 'Klub Sains & Koding',
        predikat: 'Baik' as const,
        keterangan: 'Menunjukkan ketekunan dalam latihan olimpiade KSM dan proyek koding madrasah.',
      },
      {
        nama: 'Rebana / Hadroh & Kaligrafi',
        predikat: 'Baik' as const,
        keterangan: 'Terampil dalam menulis khat naskhi dan kompak dalam latihan seni islami.',
      },
      {
        nama: 'Palang Merah Remaja (PMR)',
        predikat: 'Sangat Baik' as const,
        keterangan: 'Sigap membantu kegiatan UKS dan peduli kesehatan lingkungan madrasah.',
      },
    ];

    semesterReports[semKey] = {
      id: semKey,
      studentId: student.id,
      semester,
      tahunPelajaran: tahun,
      sakit: sIdx % 4 === 0 ? 1 : 0,
      izin: sIdx % 3 === 0 ? 1 : 0,
      alfa: student.id === 'std-7a-05' ? 2 : 0,
      ekstrakurikuler: [
        { id: `eks-1-${student.id}`, ...ekskulPool[0] },
        { id: `eks-2-${student.id}`, ...ekskulPool[1 + (sIdx % 4)] },
      ],
      prestasi:
        base >= 89
          ? [
              {
                id: `prs-1-${student.id}`,
                jenis: 'Akademik / KSM',
                keterangan:
                  'Juara 1 Seleksi Kompetisi Sains Madrasah (KSM) Tingkat Madrasah Tahun 2026',
              },
            ]
          : [],
      catatanWaliKelas:
        base >= 88
          ? 'Pertahankan prestasi akademik, kedisiplinan ibadah, dan pengamalan akhlak Aswaja serta Panca Cinta yang telah dicapai pada semester ini.'
          : base >= 78
          ? 'Perkembangan belajar dan sikap sudah baik. Tingkatkan pemahaman mendalam pada mata pelajaran eksakta serta kebiasaan murajaah hafalan.'
          : 'Ananda memiliki potensi yang baik. Mohon dukungan orang tua untuk memantau kehadiran, kedisiplinan belajar di rumah, dan pendampingan pada materi yang belum tuntas.',
      tanggapanOrangTua: '',
      keputusan: 'Belum Ditetapkan',
      updatedAt: now,
    };
  });

  return {
    schemaVersion: 4,
    lastModified: now,
    deviceId: 'LOKAL-MTS-01',
    profile: DEFAULT_PROFILE,
    classes: DEFAULT_CLASSES,
    subjects: DEFAULT_SUBJECTS_KMA1503,
    students: DEFAULT_STUDENTS,
    grades,
    tahfidz,
    kokurikulerPrograms: DEFAULT_KOKURIKULER_PROGRAMS,
    kokurikulerAssessments,
    semesterReports,
    syncHistory: [
      {
        id: 'sync-init',
        timestamp: now,
        type: 'snapshot_create',
        summary:
          'Inisialisasi basis data lokal KMA 1503 Tahun 2025 (Kelas VII–IX, Mulok Prakarya, Bahasa Jawa, Aswaja & Tahfidz)',
        deviceLabel: 'LOKAL-MTS-01',
        itemsAffected: DEFAULT_STUDENTS.length,
      },
    ],
  };
}
