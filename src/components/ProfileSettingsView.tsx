import React, { useEffect, useRef, useState } from 'react';
import { Check, ImagePlus, Pencil, Plus, RotateCcw, Save, Trash2, Upload, X } from 'lucide-react';
import type {
  ClassFase,
  ClassRoom,
  GradeLevel,
  MadrasahProfile,
  ReportMode,
  Semester,
  StsScoreFormula,
  Student,
} from '../types/rapor';
import { readAndResizeLogoFile } from '../utils/imageHelper';

interface ProfileSettingsViewProps {
  profile: MadrasahProfile;
  classes: ClassRoom[];
  students: Student[];
  onSaveProfile: (profile: MadrasahProfile) => void;
  onUpdateClass: (classRoom: ClassRoom) => void;
  onAddClass: (classRoom: Omit<ClassRoom, 'id'>) => void;
  onDeleteClass: (classId: string, reassignToClassId?: string) => void;
  onResetDemoData: () => void;
}

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  profile,
  classes,
  students,
  onSaveProfile,
  onUpdateClass,
  onAddClass,
  onDeleteClass,
  onResetDemoData,
}) => {
  const [form, setForm] = useState<MadrasahProfile>(profile);
  const [newClassName, setNewClassName] = useState('');
  const [newClassLevel, setNewClassLevel] = useState<GradeLevel>(7);
  const [newClassFase, setNewClassFase] = useState<ClassFase>('D');
  const [newClassWali, setNewClassWali] = useState('');
  const [newClassNip, setNewClassNip] = useState('');
  const [classError, setClassError] = useState<string | null>(null);
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [editClassDraft, setEditClassDraft] = useState<{
    name: string;
    level: GradeLevel;
    fase: ClassFase;
    waliKelas: string;
    nipWaliKelas: string;
  } | null>(null);
  const [deletingClassId, setDeletingClassId] = useState<string | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState<string>('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [uploadingSlot, setUploadingSlot] = useState<'kemenag' | 'madrasah' | null>(null);

  const kemenagInputRef = useRef<HTMLInputElement>(null);
  const madrasahInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  const handleSubmitProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile(form);
  };

  const handleLogoUpload = async (
    slot: 'kemenag' | 'madrasah',
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setLogoError(null);
    setUploadingSlot(slot);
    try {
      const dataUrl = await readAndResizeLogoFile(file, 320);
      const nextProfile: MadrasahProfile =
        slot === 'kemenag'
          ? { ...form, logoKemenagDataUrl: dataUrl }
          : { ...form, logoMadrasahDataUrl: dataUrl };
      setForm(nextProfile);
      onSaveProfile(nextProfile);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal memproses berkas logo.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleRemoveLogo = (slot: 'kemenag' | 'madrasah') => {
    setLogoError(null);
    const nextProfile: MadrasahProfile =
      slot === 'kemenag'
        ? { ...form, logoKemenagDataUrl: undefined }
        : { ...form, logoMadrasahDataUrl: undefined };
    setForm(nextProfile);
    onSaveProfile(nextProfile);
  };

  const handleStartEditClass = (cls: ClassRoom) => {
    setClassError(null);
    setDeletingClassId(null);
    setEditingClassId(cls.id);
    setEditClassDraft({
      name: cls.name,
      level: cls.level,
      fase: cls.fase || 'D',
      waliKelas: cls.waliKelas,
      nipWaliKelas: cls.nipWaliKelas,
    });
  };

  const handleSaveEditClass = (cls: ClassRoom) => {
    if (!editClassDraft) return;
    const normalizedName = editClassDraft.name.trim().toUpperCase();
    if (!normalizedName) {
      setClassError('Nama rombel tidak boleh kosong.');
      return;
    }
    const isDuplicate = classes.some(
      (c) => c.id !== cls.id && c.name.trim().toUpperCase() === normalizedName
    );
    if (isDuplicate) {
      setClassError(`Rombel Kelas ${normalizedName} sudah terdaftar.`);
      return;
    }
    onUpdateClass({
      ...cls,
      name: normalizedName,
      level: editClassDraft.level,
      fase: editClassDraft.fase,
      waliKelas: editClassDraft.waliKelas.trim() || 'Wali Kelas',
      nipWaliKelas: editClassDraft.nipWaliKelas.trim() || '-',
    });
    setClassError(null);
    setEditingClassId(null);
    setEditClassDraft(null);
  };

  const handleStartDeleteClass = (cls: ClassRoom) => {
    setClassError(null);
    setEditingClassId(null);
    setEditClassDraft(null);
    const otherClasses = classes.filter((c) => c.id !== cls.id);
    setReassignTargetId(otherClasses[0]?.id || '');
    setDeletingClassId(cls.id);
  };

  const handleConfirmDeleteClass = (classId: string) => {
    onDeleteClass(classId, reassignTargetId || undefined);
    setDeletingClassId(null);
    setReassignTargetId('');
  };

  const handleAddClassSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedName = newClassName.trim().toUpperCase();
    if (!normalizedName) {
      setClassError('Masukkan nama rombel baru terlebih dahulu (contoh: VIII-B).');
      return;
    }
    const isDuplicate = classes.some(
      (c) => c.name.trim().toUpperCase() === normalizedName
    );
    if (isDuplicate) {
      setClassError(`Rombel Kelas ${normalizedName} sudah ada.`);
      return;
    }
    setClassError(null);
    onAddClass({
      name: normalizedName,
      level: newClassLevel,
      fase: newClassFase,
      waliKelas: newClassWali.trim() || 'Wali Kelas',
      nipWaliKelas: newClassNip.trim() || '-',
    });
    setNewClassName('');
    setNewClassFase('D');
    setNewClassWali('');
    setNewClassNip('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Profil Madrasah &amp; Rombel</h1>
        <p className="text-sm text-slate-500">
          Identitas madrasah, logo Kemenag &amp; lembaga untuk kop rapor, semester aktif, dan wali kelas VII–IX.
        </p>
      </div>

      {/* Logo Kemenag & Logo Lembaga Madrasah */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Logo Kop Surat Rapor (Kemenag &amp; Lembaga Madrasah)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Unggah logo berformat PNG (transparan disarankan), JPG, WEBP, atau SVG. Tersimpan otomatis di perangkat dan langsung tampil di pratinjau maupun PDF rapor.
          </p>
        </div>

        {logoError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {logoError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Slot 1: Logo Kemenag */}
          <div className="flex items-start gap-4 rounded-lg border border-slate-200 p-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-1.5 overflow-hidden">
              {form.logoKemenagDataUrl ? (
                <img
                  src={form.logoKemenagDataUrl}
                  alt="Pratinjau Logo Kemenag"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <ImagePlus className="h-7 w-7 text-slate-300" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Logo Kementerian Agama</h3>
                <p className="text-xs text-slate-500">
                  Posisi kiri pada Kop Rapor PDF &amp; Cetak A4.
                </p>
              </div>
              <input
                ref={kemenagInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                aria-label="Unggah Logo Kementerian Agama"
                onChange={(e) => void handleLogoUpload('kemenag', e)}
                className="sr-only"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingSlot !== null}
                  onClick={() => kemenagInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {uploadingSlot === 'kemenag'
                    ? 'Memproses...'
                    : form.logoKemenagDataUrl
                      ? 'Ganti Logo Kemenag'
                      : 'Unggah Logo Kemenag'}
                </button>
                {form.logoKemenagDataUrl && (
                  <button
                    type="button"
                    onClick={() => handleRemoveLogo('kemenag')}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Slot 2: Logo Lembaga Madrasah */}
          <div className="flex items-start gap-4 rounded-lg border border-slate-200 p-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-1.5 overflow-hidden">
              {form.logoMadrasahDataUrl ? (
                <img
                  src={form.logoMadrasahDataUrl}
                  alt="Pratinjau Logo Lembaga Madrasah"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <ImagePlus className="h-7 w-7 text-slate-300" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Logo Lembaga Madrasah</h3>
                <p className="text-xs text-slate-500">
                  Posisi kanan pada Kop Rapor PDF &amp; Cetak A4.
                </p>
              </div>
              <input
                ref={madrasahInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                aria-label="Unggah Logo Lembaga Madrasah"
                onChange={(e) => void handleLogoUpload('madrasah', e)}
                className="sr-only"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingSlot !== null}
                  onClick={() => madrasahInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {uploadingSlot === 'madrasah'
                    ? 'Memproses...'
                    : form.logoMadrasahDataUrl
                      ? 'Ganti Logo Madrasah'
                      : 'Unggah Logo Madrasah'}
                </button>
                {form.logoMadrasahDataUrl && (
                  <button
                    type="button"
                    onClick={() => handleRemoveLogo('madrasah')}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Live Compact Kop Surat Preview */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <p className="text-[11px] font-medium text-slate-500 mb-3">
            Pratinjau Kop Surat Rapor
          </p>
          <div className="mx-auto max-w-2xl rounded-md bg-white px-5 py-4 border border-slate-200">
            <div className="flex items-center gap-3 border-b-[3px] border-double border-emerald-900 pb-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                {form.logoKemenagDataUrl ? (
                  <img
                    src={form.logoKemenagDataUrl}
                    alt="Logo Kemenag pada Kop"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-md border border-dashed border-slate-300 text-[10px] text-slate-400 text-center leading-tight">
                    Logo Kemenag
                  </div>
                )}
              </div>
              <div className="flex-1 text-center min-w-0">
                <p className="text-[10px] font-semibold tracking-wider text-slate-700">
                  KEMENTERIAN AGAMA REPUBLIK INDONESIA
                </p>
                <p className="text-sm font-extrabold text-emerald-900 truncate">
                  {form.namaMadrasah.toUpperCase()}
                </p>
                <p className="text-[10px] text-slate-600 truncate">
                  {[
                    form.nsm.trim() ? `NSM: ${form.nsm.trim()}` : '',
                    form.npsn.trim() ? `NPSN: ${form.npsn.trim()}` : '',
                    [form.alamat, form.kabupatenKota, form.provinsi]
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .join(', '),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div className="flex h-14 w-14 shrink-0 items-center justify-center">
                {form.logoMadrasahDataUrl ? (
                  <img
                    src={form.logoMadrasahDataUrl}
                    alt="Logo Madrasah pada Kop"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-md border border-dashed border-slate-300 text-[10px] text-slate-400 text-center leading-tight">
                    Logo Lembaga
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <form
        onSubmit={handleSubmitProfile}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Identitas Resmi Madrasah (Kop Rapor PDF)
          </h2>
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-900 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Simpan Profil
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="prof-nama" className="block text-xs font-medium text-slate-700">
              Nama Madrasah
            </label>
            <input
              id="prof-nama"
              type="text"
              value={form.namaMadrasah}
              onChange={(e) => setForm({ ...form, namaMadrasah: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-kurikulum" className="block text-xs font-medium text-slate-700">
              Label Kurikulum
            </label>
            <input
              id="prof-kurikulum"
              type="text"
              value={form.kurikulum}
              onChange={(e) => setForm({ ...form, kurikulum: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-nsm" className="block text-xs font-medium text-slate-700">
              NSM (Nomor Statistik Madrasah)
            </label>
            <input
              id="prof-nsm"
              type="text"
              value={form.nsm}
              onChange={(e) => setForm({ ...form, nsm: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-npsn" className="block text-xs font-medium text-slate-700">
              NPSN
            </label>
            <input
              id="prof-npsn"
              type="text"
              value={form.npsn}
              onChange={(e) => setForm({ ...form, npsn: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-telp" className="block text-xs font-medium text-slate-700">
              Telepon Madrasah
            </label>
            <input
              id="prof-telp"
              type="text"
              value={form.telepon}
              onChange={(e) => setForm({ ...form, telepon: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-alamat" className="block text-xs font-medium text-slate-700">
              Alamat Lengkap
            </label>
            <input
              id="prof-alamat"
              type="text"
              value={form.alamat}
              onChange={(e) => setForm({ ...form, alamat: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-kota" className="block text-xs font-medium text-slate-700">
              Kabupaten / Kota
            </label>
            <input
              id="prof-kota"
              type="text"
              value={form.kabupatenKota}
              onChange={(e) => setForm({ ...form, kabupatenKota: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-provinsi" className="block text-xs font-medium text-slate-700">
              Provinsi
            </label>
            <input
              id="prof-provinsi"
              type="text"
              value={form.provinsi}
              onChange={(e) => setForm({ ...form, provinsi: e.target.value })}
              placeholder="Contoh: Jawa Timur (kosongkan jika tidak ditampilkan)"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-kepala" className="block text-xs font-medium text-slate-700">
              Kepala Madrasah
            </label>
            <input
              id="prof-kepala"
              type="text"
              value={form.kepalaMadrasah}
              onChange={(e) => setForm({ ...form, kepalaMadrasah: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-nip" className="block text-xs font-medium text-slate-700">
              NIP Kepala Madrasah
            </label>
            <input
              id="prof-nip"
              type="text"
              value={form.nipKepala}
              onChange={(e) => setForm({ ...form, nipKepala: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-email" className="block text-xs font-medium text-slate-700">
              Email Madrasah
            </label>
            <input
              id="prof-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-tp" className="block text-xs font-medium text-slate-700">
              Tahun Pelajaran
            </label>
            <input
              id="prof-tp"
              type="text"
              value={form.tahunPelajaran}
              onChange={(e) => setForm({ ...form, tahunPelajaran: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-smt" className="block text-xs font-medium text-slate-700">
              Semester Aktif
            </label>
            <select
              id="prof-smt"
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: e.target.value as Semester })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            >
              <option value="Ganjil">Semester 1 (Ganjil)</option>
              <option value="Genap">Semester 2 (Genap)</option>
            </select>
          </div>

          <div>
            <label htmlFor="prof-jenis-rapor" className="block text-xs font-medium text-slate-700">
              Mode Rapor Aktif (STS / SAS)
            </label>
            <select
              id="prof-jenis-rapor"
              value={form.jenisRapor}
              onChange={(e) => setForm({ ...form, jenisRapor: e.target.value as ReportMode })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            >
              <option value="STS">Rapor STS — Sumatif Tengah Semester</option>
              <option value="SAS">Rapor SAS — Sumatif Akhir Semester</option>
            </select>
          </div>

          <div>
            <label htmlFor="prof-tempat-rapor" className="block text-xs font-medium text-slate-700">
              Tempat Penetapan Rapor
            </label>
            <input
              id="prof-tempat-rapor"
              type="text"
              value={form.tempatRapor}
              onChange={(e) => setForm({ ...form, tempatRapor: e.target.value })}
              placeholder="Contoh: Tuban (dicetak sebelum tanggal rapor)"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-tgl" className="block text-xs font-medium text-slate-700">
              Tanggal Tanda Tangan Rapor
            </label>
            <input
              id="prof-tgl"
              type="date"
              value={form.tanggalRapor}
              onChange={(e) => setForm({ ...form, tanggalRapor: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="prof-hitung-sts" className="block text-xs font-medium text-slate-700">
              Rumus Perhitungan Nilai Rapor STS
            </label>
            <select
              id="prof-hitung-sts"
              value={form.hitungNilaiSts}
              onChange={(e) =>
                setForm({ ...form, hitungNilaiSts: e.target.value as StsScoreFormula })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
            >
              <option value="sts_dan_sumatif">
                Gabungan Sumatif + Nilai STS (Sesuai Bobot)
              </option>
              <option value="sts_murni">
                Nilai STS Murni (Langsung Nilai Ujian STS)
              </option>
            </select>
          </div>
        </div>
      </form>

      {/* Rombel & Wali Kelas */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Pengaturan Rombel &amp; Wali Kelas (Kelas VII–IX)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambah, ubah nama/tingkat/wali kelas, atau hapus rombel. Nama dan NIP wali kelas dicetak otomatis pada rapor PDF.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {classes.length} rombel aktif
          </span>
        </div>

        {classError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {classError}
          </div>
        )}

        <div className="space-y-3">
          {classes.map((cls) => {
            const studentCount = students.filter((s) => s.classId === cls.id).length;
            const isEditing = editingClassId === cls.id && editClassDraft !== null;
            const isDeleting = deletingClassId === cls.id;
            const otherClasses = classes.filter((c) => c.id !== cls.id);

            return (
              <div
                key={cls.id}
                className="rounded-lg border border-slate-200 p-4 space-y-3"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600">
                          Nama Rombel
                          <input
                            type="text"
                            aria-label="Edit Nama Rombel"
                            value={editClassDraft.name}
                            onChange={(e) =>
                              setEditClassDraft({ ...editClassDraft, name: e.target.value })
                            }
                            className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-semibold uppercase text-slate-900 focus:border-emerald-700 focus:outline-none"
                          />
                        </label>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600">
                          Tingkat
                          <select
                            aria-label="Edit Tingkat Rombel"
                            value={editClassDraft.level}
                            onChange={(e) =>
                              setEditClassDraft({
                                ...editClassDraft,
                                level: Number(e.target.value) as GradeLevel,
                              })
                            }
                            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                          >
                            <option value={7}>Kelas 7</option>
                            <option value={8}>Kelas 8</option>
                            <option value={9}>Kelas 9</option>
                          </select>
                        </label>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600">
                          Fase
                          <select
                            aria-label="Edit Fase Rombel"
                            value={editClassDraft.fase}
                            onChange={(e) =>
                              setEditClassDraft({
                                ...editClassDraft,
                                fase: e.target.value as ClassFase,
                              })
                            }
                            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                          >
                            <option value="D">Fase D (MTs)</option>
                            <option value="A">Fase A</option>
                            <option value="B">Fase B</option>
                            <option value="C">Fase C</option>
                            <option value="E">Fase E</option>
                            <option value="F">Fase F</option>
                          </select>
                        </label>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-600">
                          Nama Wali Kelas
                          <input
                            type="text"
                            aria-label="Edit Nama Wali Kelas"
                            value={editClassDraft.waliKelas}
                            onChange={(e) =>
                              setEditClassDraft({
                                ...editClassDraft,
                                waliKelas: e.target.value,
                              })
                            }
                            className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                          />
                        </label>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-slate-600">
                          NIP Wali Kelas
                          <input
                            type="text"
                            aria-label="Edit NIP Wali Kelas"
                            value={editClassDraft.nipWaliKelas}
                            onChange={(e) =>
                              setEditClassDraft({
                                ...editClassDraft,
                                nipWaliKelas: e.target.value,
                              })
                            }
                            className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-700 focus:outline-none"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingClassId(null);
                          setEditClassDraft(null);
                          setClassError(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveEditClass(cls)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-900 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Simpan Rombel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:items-center flex-1 min-w-0">
                      <div>
                        <p className="text-sm font-bold text-slate-900">Kelas {cls.name}</p>
                        <p className="text-xs text-slate-500 font-mono tabular-nums">
                          Tingkat {cls.level} · Fase {cls.fase} · {studentCount} siswa
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-400">Wali Kelas</p>
                        <p className="text-xs font-medium text-slate-800 truncate">
                          {cls.waliKelas}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-400">NIP</p>
                        <p className="font-mono text-xs text-slate-600 tabular-nums truncate">
                          {cls.nipWaliKelas}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Ubah rombel ${cls.name}`}
                        onClick={() => handleStartEditClass(cls)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Ubah
                      </button>
                      <button
                        type="button"
                        disabled={classes.length <= 1}
                        title={
                          classes.length <= 1
                            ? 'Minimal harus ada 1 rombel aktif'
                            : `Hapus rombel Kelas ${cls.name}`
                        }
                        aria-label={`Hapus rombel ${cls.name}`}
                        onClick={() => handleStartDeleteClass(cls)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Hapus
                      </button>
                    </div>
                  </div>
                )}

                {isDeleting && (
                  <div className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50/70 p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1 text-xs text-red-900">
                      {studentCount > 0 ? (
                        <>
                          <p className="font-semibold">
                            Kelas {cls.name} masih memiliki {studentCount} peserta didik.
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <label htmlFor={`reassign-${cls.id}`} className="text-red-800">
                              Pindahkan siswa ke rombel:
                            </label>
                            <select
                              id={`reassign-${cls.id}`}
                              value={reassignTargetId}
                              onChange={(e) => setReassignTargetId(e.target.value)}
                              className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 focus:border-emerald-700 focus:outline-none"
                            >
                              {otherClasses.map((other) => (
                                <option key={other.id} value={other.id}>
                                  Kelas {other.name} (Tingkat {other.level})
                                </option>
                              ))}
                            </select>
                          </div>
                        </>
                      ) : (
                        <p className="font-medium">
                          Hapus rombel <strong>Kelas {cls.name}</strong> dari daftar madrasah?
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleConfirmDeleteClass(cls.id)}
                        className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap cursor-pointer"
                      >
                        {studentCount > 0 ? 'Pindahkan & Hapus' : 'Ya, Hapus Rombel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingClassId(null)}
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <form
          onSubmit={handleAddClassSubmit}
          className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-6 sm:items-end"
        >
          <div>
            <label htmlFor="new-cls-name" className="block text-xs font-medium text-slate-600">
              Nama Rombel Baru
            </label>
            <input
              id="new-cls-name"
              type="text"
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              placeholder="VIII-B"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-cls-lvl" className="block text-xs font-medium text-slate-600">
              Tingkat
            </label>
            <select
              id="new-cls-lvl"
              value={newClassLevel}
              onChange={(e) => setNewClassLevel(Number(e.target.value) as GradeLevel)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
            >
              <option value={7}>Kelas 7 (VII)</option>
              <option value={8}>Kelas 8 (VIII)</option>
              <option value={9}>Kelas 9 (IX)</option>
            </select>
          </div>
          <div>
            <label htmlFor="new-cls-fase" className="block text-xs font-medium text-slate-600">
              Fase
            </label>
            <select
              id="new-cls-fase"
              value={newClassFase}
              onChange={(e) => setNewClassFase(e.target.value as ClassFase)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
            >
              <option value="D">Fase D (MTs)</option>
              <option value="A">Fase A</option>
              <option value="B">Fase B</option>
              <option value="C">Fase C</option>
              <option value="E">Fase E</option>
              <option value="F">Fase F</option>
            </select>
          </div>
          <div>
            <label htmlFor="new-cls-wali" className="block text-xs font-medium text-slate-600">
              Wali Kelas
            </label>
            <input
              id="new-cls-wali"
              type="text"
              value={newClassWali}
              onChange={(e) => setNewClassWali(e.target.value)}
              placeholder="Nama Guru"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-cls-nip" className="block text-xs font-medium text-slate-600">
              NIP
            </label>
            <input
              id="new-cls-nip"
              type="text"
              value={newClassNip}
              onChange={(e) => setNewClassNip(e.target.value)}
              placeholder="1985..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-emerald-700 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah Rombel
          </button>
        </form>
      </section>

      {/* Reset Local Data */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Atur Ulang Data Bawaan</h2>
          <p className="text-xs text-slate-500">
            Mengembalikan seluruh data siswa, nilai, dan kurikulum ke contoh awal MTs Terpadu.
          </p>
        </div>
        {confirmReset ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onResetDemoData();
                setConfirmReset(false);
              }}
              className="rounded-lg bg-red-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
            >
              Ya, Atur Ulang Sekarang
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Data Awal
          </button>
        )}
      </section>
    </div>
  );
};
