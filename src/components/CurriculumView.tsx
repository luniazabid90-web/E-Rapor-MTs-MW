import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ScoreWeights, Subject, SubjectGroup } from '../types/rapor';

interface CurriculumViewProps {
  subjects: Subject[];
  weights: ScoreWeights;
  onUpdateWeights: (weights: ScoreWeights) => void;
  onAddSubject: (subject: Omit<Subject, 'id'>) => void;
  onUpdateSubject: (id: string, subject: Omit<Subject, 'id'>) => void;
  onDeleteSubject: (id: string) => void;
}

const GROUP_LABELS: Record<SubjectGroup, string> = {
  A: 'Kelompok A — Pendidikan Agama Islam & Bahasa Arab (Wajib Khas Madrasah)',
  B: 'Kelompok B — Mata Pelajaran Umum (KMA 1503 Tahun 2025 Fase D)',
  C: 'Kelompok C — Muatan Lokal (Prakarya, Bahasa Jawa, Aswaja Ke-NU-an) & Tambahan Tahfidz',
};

export const CurriculumView: React.FC<CurriculumViewProps> = ({
  subjects,
  weights,
  onUpdateWeights,
  onAddSubject,
  onUpdateSubject,
  onDeleteSubject,
}) => {
  const [groupFilter, setGroupFilter] = useState<'all' | SubjectGroup>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    group: 'C' as SubjectGroup,
    kktp: 75,
    guruPengampu: '',
    jpPerMinggu: 2,
    tp1: '',
    tp2: '',
  });
  const [errorMsg, setErrorMsg] = useState('');

  const weightTotal = weights.sumatif + weights.sts + weights.sas;

  const openAdd = () => {
    setEditingId(null);
    setForm({
      code: '',
      name: '',
      group: 'C',
      kktp: 75,
      guruPengampu: '',
      jpPerMinggu: 2,
      tp1: '',
      tp2: '',
    });
    setErrorMsg('');
    setModalOpen(true);
  };

  const openEdit = (subj: Subject) => {
    setEditingId(subj.id);
    setForm({
      code: subj.code,
      name: subj.name,
      group: subj.group,
      kktp: subj.kktp,
      guruPengampu: subj.guruPengampu,
      jpPerMinggu: subj.jpPerMinggu,
      tp1: subj.tujuanPembelajaran[0] || '',
      tp2: subj.tujuanPembelajaran[1] || '',
    });
    setErrorMsg('');
    setModalOpen(true);
  };

  const handleSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) {
      setErrorMsg('Kode dan Nama Mata Pelajaran wajib diisi.');
      return;
    }
    if (form.kktp < 50 || form.kktp > 95) {
      setErrorMsg('Nilai KKTP harus antara 50 hingga 95.');
      return;
    }
    const payload: Omit<Subject, 'id'> = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      group: form.group,
      kktp: Math.round(form.kktp),
      guruPengampu: form.guruPengampu.trim() || 'Guru Pengampu',
      jpPerMinggu: Math.max(1, Math.round(form.jpPerMinggu)),
      tujuanPembelajaran: [form.tp1.trim(), form.tp2.trim()].filter((v) => v.length > 0),
    };
    if (editingId) {
      onUpdateSubject(editingId, payload);
    } else {
      onAddSubject(payload);
    }
    setModalOpen(false);
  };

  const groupsToShow: SubjectGroup[] =
    groupFilter === 'all' ? ['A', 'B', 'C'] : [groupFilter];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Struktur Kurikulum KMA 1503/2025 &amp; KKTP
          </h1>
          <p className="text-sm text-slate-500">
            Atur mata pelajaran Kelompok A, Kelompok B (Umum), Muatan Lokal (Prakarya, Bahasa Jawa, Aswaja), Tambahan Tahfidz, KKTP, dan TP.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Mapel
        </button>
      </div>

      {/* Bobot Nilai Formula Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Formula Bobot Nilai Akhir (Kurikulum Merdeka)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Perubahan bobot otomatis diterapkan pada perhitungan Nilai Akhir di seluruh kelas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="text-xs font-medium text-slate-700">
              Sumatif Lingkup (%)
              <input
                type="number"
                min={0}
                max={100}
                value={weights.sumatif}
                onChange={(e) =>
                  onUpdateWeights({ ...weights, sumatif: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-1 block w-24 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              STS (%)
              <input
                type="number"
                min={0}
                max={100}
                value={weights.sts}
                onChange={(e) =>
                  onUpdateWeights({ ...weights, sts: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-1 block w-24 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
              />
            </label>
            <label className="text-xs font-medium text-slate-700">
              SAS (%)
              <input
                type="number"
                min={0}
                max={100}
                value={weights.sas}
                onChange={(e) =>
                  onUpdateWeights({ ...weights, sas: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-1 block w-24 rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
              />
            </label>
            <div className="pt-4 text-xs font-medium">
              Total:{' '}
              <span
                className={`font-mono font-semibold tabular-nums ${
                  weightTotal === 100 ? 'text-emerald-800' : 'text-amber-700'
                }`}
              >
                {weightTotal}%
              </span>
              {weightTotal !== 100 && (
                <span className="ml-2 text-amber-700">(Dinormalisasi otomatis)</span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Filter Tabs */}
      <div
        className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
        role="tablist"
        aria-label="Filter Kelompok Mata Pelajaran"
      >
        {(
          [
            ['all', `Semua Mapel (${subjects.length})`],
            ['A', 'Kelompok A · PAI & Arab'],
            ['B', 'Kelompok B · Umum'],
            ['C', 'Kelompok C · Mulok & Terpadu'],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            role="tab"
            aria-selected={groupFilter === val}
            onClick={() => setGroupFilter(val)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              groupFilter === val
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Subject Tables by Group */}
      <div className="space-y-6">
        {groupsToShow.map((grp) => {
          const list = subjects.filter((s) => s.group === grp);
          return (
            <section key={grp} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                <h2 className="text-sm font-semibold text-slate-900">{GROUP_LABELS[grp]}</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="px-5 py-2.5 w-20">Kode</th>
                      <th className="px-4 py-2.5">Mata Pelajaran &amp; Pengampu</th>
                      <th className="px-4 py-2.5 text-right w-20">KKTP</th>
                      <th className="px-4 py-2.5 text-right w-16">JP</th>
                      <th className="px-4 py-2.5">Bank Tujuan Pembelajaran (Deskripsi Rapor)</th>
                      <th className="px-5 py-2.5 text-right w-24">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {list.map((subj) => (
                      <tr key={subj.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-emerald-800">
                          {subj.code}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{subj.name}</p>
                          <p className="text-xs text-slate-500">{subj.guruPengampu}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {subj.kktp}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {subj.jpPerMinggu}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 max-w-md">
                          {subj.tujuanPembelajaran.length > 0 ? (
                            <ul className="list-disc pl-4 space-y-0.5">
                              {subj.tujuanPembelajaran.map((tp, i) => (
                                <li key={i}>{tp}</li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-slate-400">Belum ada TP</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Ubah mapel ${subj.name}`}
                              onClick={() => openEdit(subj)}
                              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            {!subj.isTahfidz && (
                              <button
                                type="button"
                                aria-label={`Hapus mapel ${subj.name}`}
                                onClick={() => onDeleteSubject(subj.id)}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>

      {/* Add / Edit Subject Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="subject-modal-title"
        >
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 id="subject-modal-title" className="text-base font-bold text-slate-900">
                {editingId ? 'Ubah Mata Pelajaran' : 'Tambah Mata Pelajaran Baru'}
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
            <form onSubmit={handleSaveSubject} className="p-6 space-y-4">
              {errorMsg && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="subj-code" className="block text-xs font-medium text-slate-700">
                    Kode *
                  </label>
                  <input
                    id="subj-code"
                    type="text"
                    maxLength={6}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-emerald-700 focus:outline-none"
                    placeholder="KTB"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="subj-name" className="block text-xs font-medium text-slate-700">
                    Nama Mata Pelajaran *
                  </label>
                  <input
                    id="subj-name"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    placeholder="Contoh: Kitab Kuning / Nahwu Sharaf"
                  />
                </div>
                <div>
                  <label htmlFor="subj-group" className="block text-xs font-medium text-slate-700">
                    Kelompok
                  </label>
                  <select
                    id="subj-group"
                    value={form.group}
                    onChange={(e) => setForm({ ...form, group: e.target.value as SubjectGroup })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  >
                    <option value="A">Kelompok A (PAI &amp; Arab)</option>
                    <option value="B">Kelompok B (Umum)</option>
                    <option value="C">Kelompok C (Mulok/Terpadu)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="subj-kktp" className="block text-xs font-medium text-slate-700">
                    KKTP (50–95)
                  </label>
                  <input
                    id="subj-kktp"
                    type="number"
                    min={50}
                    max={95}
                    value={form.kktp}
                    onChange={(e) => setForm({ ...form, kktp: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="subj-jp" className="block text-xs font-medium text-slate-700">
                    JP / Minggu
                  </label>
                  <input
                    id="subj-jp"
                    type="number"
                    min={1}
                    max={12}
                    value={form.jpPerMinggu}
                    onChange={(e) => setForm({ ...form, jpPerMinggu: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="subj-guru" className="block text-xs font-medium text-slate-700">
                    Guru Pengampu
                  </label>
                  <input
                    id="subj-guru"
                    type="text"
                    value={form.guruPengampu}
                    onChange={(e) => setForm({ ...form, guruPengampu: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="subj-tp1" className="block text-xs font-medium text-slate-700">
                    Tujuan Pembelajaran 1 (untuk Deskripsi Capaian Otomatis)
                  </label>
                  <textarea
                    id="subj-tp1"
                    rows={2}
                    value={form.tp1}
                    onChange={(e) => setForm({ ...form, tp1: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    placeholder="memahami kaidah dasar materi..."
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="subj-tp2" className="block text-xs font-medium text-slate-700">
                    Tujuan Pembelajaran 2
                  </label>
                  <textarea
                    id="subj-tp2"
                    rows={2}
                    value={form.tp2}
                    onChange={(e) => setForm({ ...form, tp2: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    placeholder="menerapkan konsep dalam praktik..."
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
                  Simpan Mapel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
