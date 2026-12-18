import React, { useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ClassRoom, Gender, Student } from '../types/rapor';
import { formatIndonesianDate, validateStudentInput } from '../utils/raporLogic';
import {
  applyStudentImport,
  downloadStudentTemplateXlsx,
  parseStudentImportBuffer,
  type StudentImportPreviewResult,
} from '../utils/studentImport';

interface StudentsViewProps {
  classes: ClassRoom[];
  students: Student[];
  onAddStudent: (student: Omit<Student, 'id' | 'updatedAt'>) => void;
  onUpdateStudent: (id: string, student: Omit<Student, 'id' | 'updatedAt'>) => void;
  onDeleteStudent: (id: string) => void;
  onBatchImportStudents: (nextStudents: Student[], summary: string, affectedCount: number) => void;
  onOpenReport: (studentId: string) => void;
}

interface StudentFormState {
  nis: string;
  nisn: string;
  nama: string;
  jenisKelamin: Gender;
  tempatLahir: string;
  tanggalLahir: string;
  agama: string;
  classId: string;
  namaAyah: string;
  namaIbu: string;
  alamat: string;
  teleponWali: string;
}

const EMPTY_FORM = (defaultClassId: string): StudentFormState => ({
  nis: '',
  nisn: '',
  nama: '',
  jenisKelamin: 'L',
  tempatLahir: '',
  tanggalLahir: '2014-01-01',
  agama: 'Islam',
  classId: defaultClassId,
  namaAyah: '',
  namaIbu: '',
  alamat: '',
  teleponWali: '',
});

export const StudentsView: React.FC<StudentsViewProps> = ({
  classes,
  students,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onBatchImportStudents,
  onOpenReport,
}) => {
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<StudentFormState>(() => EMPTY_FORM(classes[0]?.id || ''));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Per-class Excel/CSV Import Modal State
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importClassId, setImportClassId] = useState<string>(() => classes[0]?.id || '');
  const [importFileName, setImportFileName] = useState<string>('');
  const [importBuffer, setImportBuffer] = useState<ArrayBuffer | null>(null);
  const [duplicateMode, setDuplicateMode] = useState<'skip' | 'update'>('skip');
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  const activeFilterClass = useMemo(
    () =>
      selectedClassId !== 'all'
        ? classes.find((c) => c.id === selectedClassId) || classes[0]
        : classes[0],
    [classes, selectedClassId]
  );

  const importTargetClass = useMemo(
    () => classes.find((c) => c.id === importClassId) || classes[0],
    [classes, importClassId]
  );

  const handleDownloadExcelTemplate = async (className: string) => {
    setDownloadingTemplate(true);
    try {
      await downloadStudentTemplateXlsx(className);
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const importPreview: StudentImportPreviewResult | null = useMemo(() => {
    if (!importBuffer || !importTargetClass) return null;
    return parseStudentImportBuffer(importBuffer, importTargetClass.id, students);
  }, [importBuffer, importTargetClass, students]);

  const openImportModal = () => {
    const defaultClass = selectedClassId !== 'all' ? selectedClassId : classes[0]?.id || '';
    setImportClassId(defaultClass);
    setImportFileName('');
    setImportBuffer(null);
    setDuplicateMode('skip');
    setImportModalOpen(true);
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const buffer = await file.arrayBuffer();
    setImportFileName(file.name);
    setImportBuffer(buffer);
  };

  const actionableImportCount = importPreview
    ? importPreview.validNewCount + (duplicateMode === 'update' ? importPreview.updateMatchCount : 0)
    : 0;

  const handleConfirmImport = () => {
    if (!importPreview || !importTargetClass || actionableImportCount === 0) return;
    const result = applyStudentImport(students, importPreview.rows, duplicateMode);
    const affected = result.addedCount + result.updatedCount;
    const parts: string[] = [];
    if (result.addedCount > 0) parts.push(`${result.addedCount} siswa baru ditambahkan`);
    if (result.updatedCount > 0) parts.push(`${result.updatedCount} data siswa diperbarui`);
    const summary = `Impor Kelas ${importTargetClass.name}: ${parts.join(', ')}${
      result.skippedCount > 0 ? ` (${result.skippedCount} dilewati)` : ''
    }.`;

    onBatchImportStudents(result.nextStudents, summary, affected);
    setSelectedClassId(importTargetClass.id);
    setImportModalOpen(false);
    setImportBuffer(null);
    setImportFileName('');
  };

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students
      .filter((s) => (selectedClassId === 'all' ? true : s.classId === selectedClassId))
      .filter(
        (s) =>
          !q ||
          s.nama.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.nisn.toLowerCase().includes(q)
      )
      .sort((a, b) => a.classId.localeCompare(b.classId) || a.nama.localeCompare(b.nama, 'id'));
  }, [students, selectedClassId, searchQuery]);

  const openAddModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM(selectedClassId !== 'all' ? selectedClassId : classes[0]?.id || ''));
    setErrors({});
    setModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingId(student.id);
    setForm({
      nis: student.nis,
      nisn: student.nisn,
      nama: student.nama,
      jenisKelamin: student.jenisKelamin,
      tempatLahir: student.tempatLahir,
      tanggalLahir: student.tanggalLahir,
      agama: student.agama,
      classId: student.classId,
      namaAyah: student.namaAyah,
      namaIbu: student.namaIbu,
      alamat: student.alamat,
      teleponWali: student.teleponWali,
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateStudentInput(form, students, editingId ?? undefined);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    const payload = {
      ...form,
      nis: form.nis.trim(),
      nisn: form.nisn.trim(),
      nama: form.nama.trim(),
      tempatLahir: form.tempatLahir.trim(),
      namaAyah: form.namaAyah.trim(),
      namaIbu: form.namaIbu.trim(),
      alamat: form.alamat.trim(),
      teleponWali: form.teleponWali.trim(),
    };
    if (editingId) {
      onUpdateStudent(editingId, payload);
    } else {
      onAddStudent(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Data Peserta Didik (Kelas VII–IX)</h1>
          <p className="text-sm text-slate-500">
            Menampilkan {filteredStudents.length} dari {students.length} peserta didik terdaftar
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeFilterClass && (
            <button
              type="button"
              disabled={downloadingTemplate}
              onClick={() => void handleDownloadExcelTemplate(activeFilterClass.name)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-700/40 bg-emerald-50/70 px-3.5 py-2 text-sm font-medium text-emerald-900 hover:bg-emerald-100/70 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              {downloadingTemplate ? 'Menyiapkan...' : 'Unduh Template Excel'}
            </button>
          )}
          <button
            type="button"
            onClick={openImportModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Impor Excel / CSV
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah Siswa
          </button>
        </div>
      </div>

      {/* Controls: Class Segmented Tabs + Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between rounded-xl border border-slate-200 bg-white p-4">
        <div
          className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          role="tablist"
          aria-label="Filter Rombel"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedClassId === 'all'}
            onClick={() => setSelectedClassId('all')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedClassId === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua ({students.length})
          </button>
          {classes.map((cls) => {
            const count = students.filter((s) => s.classId === cls.id).length;
            return (
              <button
                key={cls.id}
                type="button"
                role="tab"
                aria-selected={selectedClassId === cls.id}
                onClick={() => setSelectedClassId(cls.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedClassId === cls.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cls.name} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Cari siswa berdasarkan nama, NIS, atau NISN"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, NIS, atau NISN..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Students Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              Tidak ada data peserta didik yang sesuai filter.
            </p>
            <p className="text-xs text-slate-500">
              Ubah kata kunci pencarian atau tambahkan peserta didik baru ke rombel ini.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-900 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Tambah Siswa Baru
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-xs font-medium text-slate-500">
                  <th className="w-10 px-3 py-3">No</th>
                  <th className="px-3 py-3 whitespace-nowrap">NIS / NISN</th>
                  <th className="px-3 py-3">Nama Lengkap</th>
                  <th className="px-3 py-3 whitespace-nowrap">Kelas</th>
                  <th className="px-3 py-3 whitespace-nowrap">Orang Tua / Wali</th>
                  <th className="sticky right-0 bg-slate-50/95 px-4 py-3 text-right whitespace-nowrap border-l border-slate-200/70">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredStudents.map((st, idx) => {
                  const cls = classes.find((c) => c.id === st.classId);
                  const birthSummary = [
                    st.tempatLahir,
                    formatIndonesianDate(st.tanggalLahir),
                  ]
                    .filter(Boolean)
                    .join(', ');
                  const detailSummary = [birthSummary, st.alamat].filter(Boolean).join(' · ');

                  return (
                    <tr key={st.id} className="group hover:bg-slate-50/80 transition-colors">
                      <td className="px-3 py-3 font-mono text-xs text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        <div>{st.nis}</div>
                        <div className="text-[11px] text-slate-400">{st.nisn}</div>
                      </td>
                      <td className="px-3 py-3 min-w-[190px]">
                        <p className="font-medium text-slate-900 leading-snug">{st.nama}</p>
                        <p
                          className="text-xs text-slate-500 truncate max-w-[260px] mt-0.5"
                          title={detailSummary}
                        >
                          {detailSummary || '-'}
                        </p>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="text-xs font-semibold text-slate-800">
                          {cls?.name || '-'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {st.jenisKelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600">
                        <div className="truncate max-w-[145px] text-slate-700">
                          {st.namaAyah || '-'}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
                          {st.teleponWali || '-'}
                        </div>
                      </td>
                      <td className="sticky right-0 bg-white group-hover:bg-slate-50 px-4 py-3 text-right whitespace-nowrap border-l border-slate-100 transition-colors">
                        {confirmDeleteId === st.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteStudent(st.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenReport(st.id)}
                              className="rounded-md border border-emerald-700/30 bg-emerald-50/50 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:border-emerald-700 hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Rapor
                            </button>
                            <button
                              type="button"
                              aria-label={`Ubah data ${st.nama}`}
                              onClick={() => openEditModal(st)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              Ubah
                            </button>
                            <button
                              type="button"
                              aria-label={`Hapus siswa ${st.nama}`}
                              onClick={() => setConfirmDeleteId(st.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:border-red-300 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                              Hapus
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-modal-title"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 id="student-modal-title" className="text-base font-bold text-slate-900">
                {editingId ? 'Ubah Data Peserta Didik' : 'Tambah Peserta Didik Baru'}
              </h2>
              <button
                type="button"
                aria-label="Tutup dialog"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="std-nama" className="block text-xs font-medium text-slate-700">
                    Nama Lengkap Peserta Didik *
                  </label>
                  <input
                    id="std-nama"
                    type="text"
                    value={form.nama}
                    onChange={(e) => setForm({ ...form, nama: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    placeholder="Contoh: Muhammad Rayhan Al-Faruq"
                  />
                  {errors.nama && <p className="mt-1 text-xs text-red-600">{errors.nama}</p>}
                </div>

                <div>
                  <label htmlFor="std-nis" className="block text-xs font-medium text-slate-700">
                    NIS (Nomor Induk Siswa) *
                  </label>
                  <input
                    id="std-nis"
                    type="text"
                    value={form.nis}
                    onChange={(e) => setForm({ ...form, nis: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
                    placeholder="262707015"
                  />
                  {errors.nis && <p className="mt-1 text-xs text-red-600">{errors.nis}</p>}
                </div>

                <div>
                  <label htmlFor="std-nisn" className="block text-xs font-medium text-slate-700">
                    NISN (10 Digit) *
                  </label>
                  <input
                    id="std-nisn"
                    type="text"
                    maxLength={10}
                    value={form.nisn}
                    onChange={(e) => setForm({ ...form, nisn: e.target.value.replace(/\D/g, '') })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
                    placeholder="0148291099"
                  />
                  {errors.nisn && <p className="mt-1 text-xs text-red-600">{errors.nisn}</p>}
                </div>

                <div>
                  <label htmlFor="std-class" className="block text-xs font-medium text-slate-700">
                    Rombel / Kelas *
                  </label>
                  <select
                    id="std-class"
                    value={form.classId}
                    onChange={(e) => setForm({ ...form, classId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  >
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        Kelas {cls.name} (Tingkat {cls.level})
                      </option>
                    ))}
                  </select>
                  {errors.classId && <p className="mt-1 text-xs text-red-600">{errors.classId}</p>}
                </div>

                <div>
                  <label htmlFor="std-gender" className="block text-xs font-medium text-slate-700">
                    Jenis Kelamin
                  </label>
                  <select
                    id="std-gender"
                    value={form.jenisKelamin}
                    onChange={(e) => setForm({ ...form, jenisKelamin: e.target.value as Gender })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="std-pob" className="block text-xs font-medium text-slate-700">
                    Tempat Lahir *
                  </label>
                  <input
                    id="std-pob"
                    type="text"
                    value={form.tempatLahir}
                    onChange={(e) => setForm({ ...form, tempatLahir: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    placeholder="Bandung"
                  />
                  {errors.tempatLahir && (
                    <p className="mt-1 text-xs text-red-600">{errors.tempatLahir}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="std-dob" className="block text-xs font-medium text-slate-700">
                    Tanggal Lahir *
                  </label>
                  <input
                    id="std-dob"
                    type="date"
                    value={form.tanggalLahir}
                    onChange={(e) => setForm({ ...form, tanggalLahir: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                  {errors.tanggalLahir && (
                    <p className="mt-1 text-xs text-red-600">{errors.tanggalLahir}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="std-ayah" className="block text-xs font-medium text-slate-700">
                    Nama Ayah / Wali
                  </label>
                  <input
                    id="std-ayah"
                    type="text"
                    value={form.namaAyah}
                    onChange={(e) => setForm({ ...form, namaAyah: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="std-ibu" className="block text-xs font-medium text-slate-700">
                    Nama Ibu
                  </label>
                  <input
                    id="std-ibu"
                    type="text"
                    value={form.namaIbu}
                    onChange={(e) => setForm({ ...form, namaIbu: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="std-phone" className="block text-xs font-medium text-slate-700">
                    Nomor Telepon Wali
                  </label>
                  <input
                    id="std-phone"
                    type="text"
                    value={form.teleponWali}
                    onChange={(e) => setForm({ ...form, teleponWali: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="std-alamat" className="block text-xs font-medium text-slate-700">
                    Alamat Domisili
                  </label>
                  <input
                    id="std-alamat"
                    type="text"
                    value={form.alamat}
                    onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 cursor-pointer"
                >
                  {editingId ? 'Simpan Perubahan' : 'Simpan Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Per-Class Student Import Modal (CSV / XLS / XLSX) */}
      {importModalOpen && importTargetClass && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-students-modal-title"
        >
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 shrink-0">
              <div>
                <h2 id="import-students-modal-title" className="text-base font-bold text-slate-900">
                  Impor Data Siswa Per Kelas (Excel / CSV)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Mendukung format <span className="font-mono">.xlsx</span>,{' '}
                  <span className="font-mono">.xls</span>, dan{' '}
                  <span className="font-mono">.csv</span> secara offline di perangkat Anda.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog impor"
                onClick={() => setImportModalOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              {/* Step 1: Select Target Class & Download Templates */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                <div>
                  <label
                    htmlFor="import-target-class"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    1. Pilih Kelas / Rombel Tujuan
                  </label>
                  <select
                    id="import-target-class"
                    value={importTargetClass.id}
                    onChange={(e) => setImportClassId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-emerald-700 focus:outline-none"
                  >
                    {classes.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        Kelas {cls.name} (Tingkat {cls.level})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    Template Resmi Per Sel (Kelas {importTargetClass.name})
                  </span>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={downloadingTemplate}
                      onClick={() => void handleDownloadExcelTemplate(importTargetClass.name)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/40 bg-emerald-50/70 px-3.5 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100/70 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                      {downloadingTemplate
                        ? 'Menyiapkan Template...'
                        : `Unduh Template Excel (.xlsx) — ${importTargetClass.name}`}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Format Excel rapi tiap sel (tanpa koma) + petunjuk pengisian sesuai form aplikasi.
                  </p>
                </div>
              </div>

              {/* Step 2: Upload File */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  2. Pilih Berkas Daftar Siswa (.xlsx, .xls, atau .csv)
                </span>
                <input
                  ref={importFileInputRef}
                  type="file"
                  accept=".csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  aria-label="Pilih berkas Excel atau CSV daftar siswa"
                  onChange={(e) => void handleImportFileChange(e)}
                  className="sr-only"
                />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">
                      {importFileName || 'Belum ada berkas yang dipilih'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Kolom wajib: <strong>NIS</strong>, <strong>NISN (10 digit)</strong>, dan{' '}
                      <strong>Nama Lengkap</strong>. Kolom opsional: L/P, Tempat Lahir, Tanggal Lahir, Agama, Nama Ayah, Nama Ibu, No Telepon Wali, Alamat.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => importFileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {importFileName ? 'Ganti Berkas' : 'Pilih Berkas'}
                  </button>
                </div>
              </div>

              {/* Step 3: Preview & Validation */}
              {importPreview && (
                <div className="space-y-3">
                  {importPreview.fileError ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                      {importPreview.fileError}
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-slate-600">
                          Pratinjau ke <strong>Kelas {importTargetClass.name}</strong>:{' '}
                          <span className="font-semibold text-emerald-800 font-mono tabular-nums">
                            {importPreview.validNewCount} baru
                          </span>{' '}
                          ·{' '}
                          <span className="font-semibold text-amber-700 font-mono tabular-nums">
                            {importPreview.updateMatchCount} data sudah terdaftar
                          </span>{' '}
                          ·{' '}
                          <span className="font-semibold text-red-700 font-mono tabular-nums">
                            {importPreview.errorCount} perlu diperbaiki
                          </span>
                        </p>

                        {importPreview.updateMatchCount > 0 && (
                          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 text-xs">
                            <button
                              type="button"
                              onClick={() => setDuplicateMode('skip')}
                              className={`rounded-md px-2.5 py-1 font-medium whitespace-nowrap cursor-pointer ${
                                duplicateMode === 'skip'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Lewati duplikat
                            </button>
                            <button
                              type="button"
                              onClick={() => setDuplicateMode('update')}
                              className={`rounded-md px-2.5 py-1 font-medium whitespace-nowrap cursor-pointer ${
                                duplicateMode === 'update'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Perbarui data cocok
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="rounded-lg border border-slate-200 overflow-hidden">
                        <div className="max-h-60 overflow-auto">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                              <tr>
                                <th className="px-3 py-2 font-medium w-12">Baris</th>
                                <th className="px-3 py-2 font-medium">NIS / NISN</th>
                                <th className="px-3 py-2 font-medium">Nama Lengkap</th>
                                <th className="px-3 py-2 font-medium w-10">L/P</th>
                                <th className="px-3 py-2 font-medium">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {importPreview.rows.map((row) => (
                                <tr key={row.rowNumber} className="hover:bg-slate-50/70">
                                  <td className="px-3 py-2 font-mono text-slate-500 tabular-nums">
                                    {row.rowNumber}
                                  </td>
                                  <td className="px-3 py-2 font-mono tabular-nums text-slate-700">
                                    <div>{row.data.nis || '-'}</div>
                                    <div className="text-[11px] text-slate-400">
                                      {row.data.nisn || '-'}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 font-medium text-slate-900">
                                    {row.data.nama || '-'}
                                  </td>
                                  <td className="px-3 py-2 text-slate-600">
                                    {row.data.jenisKelamin}
                                  </td>
                                  <td className="px-3 py-2">
                                    {row.status === 'new' && (
                                      <span className="font-medium text-emerald-700">
                                        Siap ditambahkan
                                      </span>
                                    )}
                                    {row.status === 'update' && (
                                      <span className="font-medium text-amber-700">
                                        {duplicateMode === 'update'
                                          ? 'Perbarui data yang ada'
                                          : 'Dilewati (sudah terdaftar)'}
                                      </span>
                                    )}
                                    {row.status === 'error' && (
                                      <span className="font-medium text-red-700">
                                        {row.errors.join('; ')}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 shrink-0 bg-slate-50/50">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={actionableImportCount === 0}
                onClick={handleConfirmImport}
                className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-45 whitespace-nowrap cursor-pointer"
              >
                Impor {actionableImportCount} Siswa ke Kelas {importTargetClass.name}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
