import React, { useState, useMemo, useEffect } from 'react';
import { X, Printer, Users, BookOpen, Award, CheckCircle2, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import {
  getPredikat,
  hitungRapor,
  hitungRaporTahsin,
  hitungRanking,
  KELAS_BILINGUAL,
  formatNamaKelas,
  SEMESTER_BILINGUAL,
  PREDIKAT_LABEL_ID,
  PREDIKAT_TAHSIN_LABEL_ID,
  PREDIKAT_COLORS,
  KRITERIA_TAHSIN,
  getCatatanTahfidz,
  getCatatanTahsin,
  parseCatatan,
  formatJumlahHafalanParts
} from '../utils/tahfidzCalc';
import { usePrintDocumentTitle, executePrintWithTitle, calculateFitZoom } from '../utils/printTitleHelper';

export default function PrintKelasModal({ santriList, initialKelas, currentPeriod, onClose }) {
  // Listener keyboard ESC untuk menutup modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const kelasList = useMemo(() => {
    const set = new Set();
    // Prioritas urutan kelas standar pondok
    const standard = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس'];
    standard.forEach(k => {
      if (santriList.some(s => s.kelas === k)) {
        set.add(k);
      }
    });
    // Tambahkan kelas lainnya jika ada
    santriList.forEach(s => {
      if (s.kelas) set.add(s.kelas);
    });
    // Fallback jika belum ada data santri
    if (set.size === 0) {
      standard.forEach(k => set.add(k));
    }
    return Array.from(set);
  }, [santriList]);

  const validInitialKelas = kelasList.includes(initialKelas)
    ? initialKelas
    : (kelasList[0] || 'الأول');

  const [selectedKelas, setSelectedKelas] = useState(validInitialKelas);
  const [printMode, setPrintMode] = useState('batch'); // 'batch' (seluruh rapor) atau 'leger' (rekap nilai)
  const [zoom, setZoom] = useState(calculateFitZoom);

  // Sinkronkan skala otomatis jika orientasi layar perangkat diubah (portrait <-> landscape)
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 850) {
        setZoom(calculateFitZoom());
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const initialSem = currentPeriod?.semester === 'Genap' ? 'الثاني' : 'الأول';
  const [selectedSemester, setSelectedSemester] = useState(initialSem);

  // Tahun Pelajaran dinamis
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const startYear = currentMonth >= 6 ? currentYear : currentYear - 1;
  const defaultTahunPelajaran = `${startYear} / ${startYear + 1}`;
  const tahunPelajaran = currentPeriod?.tahun_ajaran || defaultTahunPelajaran;
  const formattedDate = currentPeriod?.tanggal_rapor || '13 Desember 2026';

  const toArabicNum = (n) => {
    const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    return n.toString().split('').map(d => arabicDigits[d] || d).join('');
  };

  const renderJumlahHafalan = (val, count) => {
    const { latin, arabic, isLong } = formatJumlahHafalanParts(val, count);
    return (
      <span style={isLong ? { fontSize: '8.6pt', whiteSpace: 'nowrap', display: 'inline-block' } : undefined}>
        {latin}
        {arabic && (
          <>
            {' '}(<span className="arabic" dir="rtl" style={{ unicodeBidi: 'isolate' }}>{arabic}</span>)
          </>
        )}
      </span>
    );
  };

  // Filter santri berdasarkan kelas yang dipilih dan urutkan ranking
  const santriKelas = useMemo(() => {
    const filtered = santriList.filter(s => s.kelas === selectedKelas);
    return hitungRanking(filtered);
  }, [santriList, selectedKelas]);

  // Statistik Kelas untuk Leger (Mencakup Santri Tahfidz & Tahsin)
  const statsKelas = useMemo(() => {
    const total = santriKelas.length;
    let totalNilaiKelas = 0;
    let countDinilai = 0;
    let tuntasCount = 0;
    let nilaiTertinggi = 0;

    santriKelas.forEach(s => {
      const calcTahfidz = s.calc || hitungRapor(s.nilaiJuz || {});
      const calcTahsin = s.is_tahsin ? hitungRaporTahsin(s.nilaiTahsin || {}) : null;
      const effectiveCalc = (s.is_tahsin && calcTahsin && calcTahsin.count > 0)
        ? calcTahsin
        : calcTahfidz;

      if (effectiveCalc.count > 0) {
        countDinilai++;
        totalNilaiKelas += parseFloat(effectiveCalc.rataRata);
        if (parseFloat(effectiveCalc.rataRata) > nilaiTertinggi) {
          nilaiTertinggi = parseFloat(effectiveCalc.rataRata);
        }
        if (effectiveCalc.predikatAkhir !== 'راسب') {
          tuntasCount++;
        }
      }
    });

    return {
      total,
      countDinilai,
      rataRataKelas: countDinilai > 0 ? (totalNilaiKelas / countDinilai).toFixed(1) : '—',
      nilaiTertinggi: countDinilai > 0 ? nilaiTertinggi.toFixed(1) : '—',
      persenTuntas: countDinilai > 0 ? Math.round((tuntasCount / countDinilai) * 100) : 0
    };
  }, [santriKelas]);

  // Format Nama File Otomatis saat Simpan PDF
  const isKelasTahsin = santriKelas && santriKelas.length > 0 && santriKelas.every(s => s.is_tahsin);
  const jenisLabel = isKelasTahsin ? 'Tahsin' : 'Tahfidz';
  const kelasLabel = formatNamaKelas(selectedKelas);
  const printTitle = (printMode === 'leger' || printMode === 'rekap')
    ? `${kelasLabel} - Rekap Leger Nilai ${jenisLabel}`
    : `${kelasLabel} - Semua Rapor ${jenisLabel}`;
  usePrintDocumentTitle(printTitle);

  const handlePrint = () => {
    executePrintWithTitle(printTitle);
  };

  // Render Tabel Vertikal Juz startJuz s/d endJuz untuk satu santri
  const renderSplitVerticalTable = (santri, startJuz, endJuz) => {
    const juzRange = [];
    for (let j = startJuz; j <= endJuz; j++) {
      juzRange.push(j);
    }

    return (
      <table className="table-split-vertical">
        <thead>
          <tr>
            <th style={{ width: '38%' }}>
              <span>Juz</span>
              <span className="arabic" style={{ fontSize: '10pt', marginLeft: '4px' }}>الجزء</span>
            </th>
            <th style={{ width: '28%' }}>
              <span>Nilai</span>
              <span className="arabic" style={{ fontSize: '10pt', marginLeft: '4px' }}>الدرجة</span>
            </th>
            <th style={{ width: '34%' }}>
              <span>Predikat</span>
              <span className="arabic" style={{ fontSize: '10pt', marginLeft: '4px' }}>التقدير</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {juzRange.map(j => {
            const val = santri.nilaiJuz?.[j];
            const hasVal = val !== undefined && val !== null && val !== '';
            const pred = hasVal ? getPredikat(val) : '';
            return (
              <tr key={j}>
                <td className="cell-split-juz">
                  Juz {toArabicNum(j)}
                </td>
                <td className={`cell-split-nilai ${hasVal ? 'has-val' : 'is-empty'}`} style={{ color: hasVal ? '#000000' : '#9ca3af' }}>
                  {hasVal ? val : '—'}
                </td>
                <td className={`cell-split-pred ${hasVal ? '' : 'is-empty'}`} style={{ color: hasVal ? '#000000' : '#9ca3af' }}>
                  {hasVal ? (
                    <span>
                      <span className="arabic" style={{ fontSize: '10pt', fontWeight: 'bold', color: '#000000' }}>{pred}</span>
                      {' '}
                      <span style={{ fontSize: '7.5pt', fontFamily: 'Calibri, sans-serif', fontWeight: 600, color: '#000000' }}>
                        ({PREDIKAT_LABEL_ID[pred] || pred})
                      </span>
                    </span>
                  ) : '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  };

  // Render Lembar Rapor Tahsin A4 Khusus Santriwati Program Tahsin dalam Mode Cetak Batch
  const renderBatchTahsinSheet = (santri, sIdx) => {
    const calcTahsin = hitungRaporTahsin(santri.nilaiTahsin || {});

    return (
      <div key={santri.id} className="batch-rapor-page">
        <div className="rapor-a4-formal rapor-tahsin-sheet">
          {/* Watermark Resmi Logo Pondok (Center Lembar Rapor) */}
          <div className="watermark-bg" aria-hidden="true">
            <img src="/logo.png" alt="" className="watermark-img" />
          </div>

          {/* 1. KOP PONDOK RESMI */}
          <div className="letterhead-wrapper">
            <img
              src="/kop-pondok.png"
              alt="Pusat Tahfidzul Qur'an Jamal Al-Haddad Tulang Bawang"
              className="letterhead-img"
            />
          </div>

          {/* SPASI 1: Setelah kop */}
          <div className="spacer-header-top"></div>

          {/* 2. JUDUL DOKUMEN: TAHSIN */}
          <div className="doc-header-formal">
            <div className="arabic title-ar">كَشْفُ دَرَجَاتِ تَحْسِيْنِ الْقُرْآنِ الْكَرِيْمِ</div>
            <h1 className="doc-title-formal title-rapor-tahfidz">Rapor Tahsin Al-Qur'an</h1>
          </div>

          {/* SPASI 2 */}
          <div className="spacer-header-bottom"></div>

          {/* 3. DATA SANTRI */}
          <table className="student-info-formal-lg">
            <tbody>
              <tr>
                <td className="info-label">
                  Nama Santri <span className="ar-label-inline">الإسم</span>
                </td>
                <td className="info-colon">:</td>
                <td className="info-val bold">{santri.nama}</td>

                <td className="info-label">
                  Kelas <span className="ar-label-inline">المستوى</span>
                </td>
                <td className="info-colon">:</td>
                <td className="info-val bold">
                  {KELAS_BILINGUAL[santri.kelas] || santri.kelas}
                </td>
              </tr>
              <tr>
                <td className="info-label">
                  Nomor Induk <span className="ar-label-inline">رقم القيد</span>
                </td>
                <td className="info-colon">:</td>
                <td className="info-val">{santri.nis || santri.id}</td>

                <td className="info-label">
                  Semester <span className="ar-label-inline">الفصل</span>
                </td>
                <td className="info-colon">:</td>
                <td className="info-val">
                  {SEMESTER_BILINGUAL[selectedSemester] || selectedSemester || 'Ganjil (الأول)'}
                </td>
              </tr>
              <tr>
                <td className="info-label">
                  Tahun Pelajaran <span className="ar-label-inline">العام</span>
                </td>
                <td className="info-colon">:</td>
                <td className="info-val">{tahunPelajaran}</td>

                <td className="info-label">
                  Jumlah Hafalan <span className="ar-label-inline">عدد الحفظ</span>
                </td>
                <td className="info-colon">:</td>
                <td className="info-val bold">
                  {renderJumlahHafalan(santri.jumlahHafalan, calcTahsin.count)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* 4. TABEL 7 KRITERIA TAHSIN RESMI */}
          <div className="section-title-formal">
            <span>A. Capaian Pembelajaran Tahsin & Tajwid Al-Qur'an</span>
          </div>

          <table className="tahsin-formal-table">
            <thead>
              <tr>
                <th style={{ width: '45px', textAlign: 'center' }}>No</th>
                <th style={{ textAlign: 'left', paddingLeft: '14px' }}>Aspek Penilaian</th>
                <th style={{ width: '135px', textAlign: 'center' }}>
                  <span>Nilai</span>
                  <span className="arabic" style={{ fontSize: '11pt', marginLeft: '4px' }}>الدرجة</span>
                </th>
                <th style={{ width: '185px', textAlign: 'center' }}>
                  <span>Predikat</span>
                  <span className="arabic" style={{ fontSize: '11pt', marginLeft: '4px' }}>التقدير</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {KRITERIA_TAHSIN.map((k, idx) => {
                const item = calcTahsin.details[k.id];
                const hasVal = item !== undefined;
                const val = hasVal ? item.nilai : '—';
                const pred = hasVal ? item.predikat : '';
                return (
                  <tr key={k.id}>
                    <td className="cell-num">{idx + 1}</td>
                    <td className="cell-aspek">
                      <span className="aspek-id bold">{k.labelId}</span>
                      <span className="aspek-ar arabic" style={{ fontSize: '11.5pt', marginLeft: '8px', color: '#166534', fontWeight: 700 }}>
                        {k.labelAr}
                      </span>
                    </td>
                    <td className={`cell-tahsin-val ${hasVal ? 'has-val' : 'is-empty'}`} style={{ color: hasVal ? '#000000' : '#9ca3af' }}>
                      {val}
                    </td>
                    <td className={`cell-tahsin-pred ${hasVal ? '' : 'is-empty'}`} style={{ color: hasVal ? '#000000' : '#9ca3af' }}>
                      {hasVal ? (
                        <span>
                          <span className="arabic" style={{ fontSize: '11.5pt', fontWeight: 'bold', color: '#000000' }}>{pred}</span>
                          {' '}
                          <span style={{ fontSize: '8pt', fontFamily: 'Calibri, sans-serif', fontWeight: 600, color: '#000000' }}>
                            ({PREDIKAT_TAHSIN_LABEL_ID[pred] || pred})
                          </span>
                        </span>
                      ) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* 5. RINGKASAN HASIL BELAJAR TAHSIN */}
          <div className="section-title-formal" style={{ marginTop: '8px', marginBottom: '4px' }}>
            <span>B. Ringkasan Hasil Belajar Tahsin</span>
          </div>

          <div className="summary-cards-4col" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginTop: '4px', marginBottom: '8px' }}>
            <div className="summary-card-item">
              <div className="summary-card-label">Total Nilai</div>
              <div className="summary-card-val" style={{ color: '#000000', fontSize: '13pt', fontWeight: 800 }}>{calcTahsin.total}</div>
            </div>

            <div className="summary-card-item">
              <div className="summary-card-label">Nilai Rata-rata</div>
              <div className="summary-card-val" style={{ color: '#000000', fontSize: '13pt', fontWeight: 800 }}>
                {calcTahsin.count > 0 ? calcTahsin.rataRata : '—'}
              </div>
            </div>

            <div className="summary-card-item">
              <div className="summary-card-label">Predikat Akhir</div>
              <div className="summary-card-val" style={{ color: '#000000', fontSize: '11.5pt', fontWeight: 800 }}>
                {calcTahsin.count > 0 ? (
                  <span>
                    <span className="arabic" style={{ fontSize: '12pt', fontWeight: 'bold', color: '#000000' }}>
                      {calcTahsin.predikatAkhir}
                    </span>
                    {' '}
                    <span style={{ fontSize: '8.5pt', fontWeight: 600, color: '#000000', fontFamily: 'Calibri, sans-serif' }}>
                      ({PREDIKAT_TAHSIN_LABEL_ID[calcTahsin.predikatAkhir] || calcTahsin.predikatAkhir})
                    </span>
                  </span>
                ) : '—'}
              </div>
            </div>
          </div>

          {/* 6. LEGENDA KRITERIA KELULUSAN */}
          <div className="legenda-kriteria-horizontal" style={{ marginTop: '6px', marginBottom: '8px', padding: '4px 8px' }}>
            <div className="legenda-title">
              <span>Kriteria Kelulusan <span className="arabic">(معيار التقدير)</span>:</span>
            </div>
            <div className="legenda-items">
              <span className="legenda-chip">90–100: <strong className="arabic">ممتاز</strong> (Istimewa)</span>
              <span className="legenda-chip">80–89: <strong className="arabic">جيد جدا</strong> (Baik Sekali)</span>
              <span className="legenda-chip">70–79: <strong className="arabic">جيد</strong> (Baik)</span>
              <span className="legenda-chip">60–69: <strong className="arabic">مقبول</strong> (Cukup)</span>
              <span className="legenda-chip">&lt;60: <strong className="arabic">راسب</strong> (Tidak Lulus)</span>
            </div>
          </div>

          {/* 7. CATATAN PEMBINA TAHSIN */}
          <div className="catatan-box-formal" style={{ marginTop: '6px', marginBottom: '8px' }}>
            <div className="catatan-title-formal">
              <span>C. Catatan Perkembangan Tahsin</span>
            </div>
            <div className="catatan-content-formal" style={{ fontSize: '9.5pt', lineHeight: 1.35, minHeight: '32px', color: '#000000' }}>
              {(() => {
                const { text, doa } = parseCatatan(getCatatanTahsin(calcTahsin.predikatAkhir, santri.catatan));
                if (!text && !doa) return null;
                return (
                  <>
                    {text && <div className="catatan-text-id">{text}</div>}
                    {doa && (
                      <div
                        className="catatan-doa-ar"
                        dir="rtl"
                        style={{
                          textAlign: 'right',
                          textAlignLast: 'right',
                          direction: 'rtl',
                          display: 'block',
                          width: '100%',
                          fontFamily: "'Amiri', serif"
                        }}
                      >
                        {doa}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
            {!getCatatanTahsin(calcTahsin.predikatAkhir, santri.catatan) && <div className="catatan-dotted-line"></div>}
          </div>

          {/* SPASI FORM TTD */}
          <div className="spacer-3" style={{ height: '14px' }}></div>

          {/* 8. TANDA TANGAN RESMI */}
          <div className="signature-container-formal">
            <div className="signature-col-formal">
              <div className="sig-role-formal">
                Mengetahui, <span className="arabic">(معرفة)</span>
              </div>
              <div className="sig-role-formal bold">
                Orang Tua / Wali Santri <span className="arabic">(ولي الطالبة)</span>
              </div>
              <div className="sig-space-formal"></div>
              <div className="sig-name-box">
                <div className="sig-name-ar-spacer">&nbsp;</div>
                <div className="sig-line-formal">
                  ( <span className="sig-solid-line"></span> )
                </div>
              </div>
            </div>

            <div className="signature-col-formal">
              <div className="sig-date-formal">
                Tulang Bawang, {formattedDate}
              </div>
              <div className="sig-role-formal bold">
                Pembina Tahfidz <span className="arabic">(رئيسة قسم التحفيظ)</span>
              </div>
              <div className="sig-space-formal"></div>
              <div className="sig-name-box">
                <div className="arabic sig-name-ar">يينى رحمواتـى</div>
                <div className="sig-name-latin">YENI RAHMAWATI</div>
              </div>
            </div>
          </div>

          {/* 9. FOOTER DOKUMEN RESMI */}
          <div className="doc-footer-formal">
            <span>E-Rapor Tahsin PPTQ Jamal Yusuf Al-Haddad • Hal. {sIdx + 1} dari {santriKelas.length}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content print-modal-container" onClick={(e) => e.stopPropagation()}>
        {/* Toolbar Aksi Header Modern & Sleek */}
        <div className="modal-header print-modal-header print-kelas-header no-print">
          {/* Baris Atas: Info Judul di Kiri & Tombol X di Ujung Paling Kanan */}
          <div className="print-header-top-bar">
            <div className="print-modal-title-box">
              <div className="print-header-top-row">
                <span className="print-badge-pill admin">
                  👑 Mode Cetak Admin
                </span>
                <span className="print-student-info-chip">
                  Kelas: {KELAS_BILINGUAL[selectedKelas] || selectedKelas} • {santriKelas.length} Santriwati
                </span>
              </div>
              <h2 className="print-modal-heading">
                CETAK PER KELAS — PPTQ JAMAL YUSUF
              </h2>
            </div>

            {/* Tombol X Merah Background Putih di Ujung Kanan Atas */}
            <button
              type="button"
              className="btn-modal-close-corner"
              onClick={onClose}
              title="Tutup"
              aria-label="Tutup Modal"
            >
              <X size={18} />
            </button>
          </div>

          {/* Baris Bawah: Seluruh Kontrol Aksi & Tombol Cetak */}
          <div className="print-modal-actions print-kelas-actions">
            {/* Pilihan Mode Cetak (Segmented Tabs) */}
            <div className="print-mode-toggle-group">
              <button
                type="button"
                className={`print-mode-btn ${printMode === 'batch' ? 'active' : ''}`}
                onClick={() => setPrintMode('batch')}
                title="Cetak seluruh lembar rapor A4 santriwati dalam kelas ini"
              >
                <BookOpen size={14} /> Rapor Santri ({santriKelas.length})
              </button>
              <button
                type="button"
                className={`print-mode-btn ${printMode === 'leger' ? 'active' : ''}`}
                onClick={() => setPrintMode('leger')}
                title="Cetak tabel rekapitulasi nilai dan ranking 1 kelas"
              >
                <Award size={14} /> Leger Nilai
              </button>
            </div>

            {/* Zoom / Scale Controls */}
            <div className="print-zoom-controls">
              <button
                type="button"
                className="btn-zoom"
                onClick={() => setZoom(prev => Math.max(0.35, +(prev - 0.05).toFixed(2)))}
                title="Perkecil Ukuran Lembar"
              >
                <ZoomOut size={14} />
              </button>
              <span className="zoom-label">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                className="btn-zoom"
                onClick={() => setZoom(prev => Math.min(1.5, +(prev + 0.05).toFixed(2)))}
                title="Perbesar Ukuran Lembar"
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                className="btn-zoom-reset"
                onClick={() => setZoom(calculateFitZoom())}
                title="Sesuaikan Pas Layar (Fit to Screen)"
              >
                <RotateCcw size={12} />
              </button>
            </div>

            {/* Pilihan Kelas */}
            <div className="print-semester-select">
              <label>Kelas:</label>
              <select
                value={selectedKelas}
                onChange={(e) => setSelectedKelas(e.target.value)}
              >
                {kelasList.map(k => (
                  <option key={k} value={k}>
                    {formatNamaKelas(k)} ({santriList.filter(s => s.kelas === k).length})
                  </option>
                ))}
              </select>
            </div>

            {/* Pilihan Semester */}
            <div className="print-semester-select">
              <label>Semester:</label>
              <select
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value)}
              >
                <option value="الأول">Ganjil 1 (الأول)</option>
                <option value="الثاني">Genap 2 (الثاني)</option>
              </select>
            </div>

            <button className="btn btn-primary btn-print-main" onClick={handlePrint}>
              <Printer size={16} /> Cetak {printMode === 'batch' ? `Rapor (${santriKelas.length} Hal)` : 'Leger Nilai'}
            </button>
          </div>
        </div>

        {/* Isi Modal Cetak */}
        <div className="modal-body print-modal-body">
          <div
            className="print-paper-wrapper"
            style={{
              zoom: zoom,
              transformOrigin: 'top center',
              transition: 'all 0.15s ease-out'
            }}
          >
            {santriKelas.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b', background: '#fff', borderRadius: '12px' }}>
                Belum ada data santriwati yang terdaftar di kelas <strong>{selectedKelas}</strong>.
              </div>
            ) : printMode === 'batch' ? (
              /* MODE 1: BATCH PRINT SELURUH RAPOR SANTRI DALAM KELAS (1 SANTRI 1 HALAMAN A4) */
              <div className="batch-rapor-container">
                {santriKelas.map((santri, sIdx) => {
                  if (santri.is_tahsin) {
                    return renderBatchTahsinSheet(santri, sIdx);
                  }

                  const calc = santri.calc || hitungRapor(santri.nilaiJuz || {});
                  const ranking = santri.ranking;

                  return (
                    <div key={santri.id} className="batch-rapor-page">
                      <div className="rapor-a4-formal">
                        {/* Watermark Resmi Logo Pondok (Center Lembar Rapor) */}
                        <div className="watermark-bg" aria-hidden="true">
                          <img src="/logo.png" alt="" className="watermark-img" />
                        </div>

                        {/* 1. KOP PONDOK RESMI */}
                        <div className="letterhead-wrapper">
                          <img
                            src="/kop-pondok.png"
                            alt="Pusat Tahfidzul Qur'an Jamal Al-Haddad Tulang Bawang"
                            className="letterhead-img"
                          />
                        </div>

                        {/* SPASI 1: Setelah kop */}
                        <div className="spacer-header-top"></div>

                        {/* 2. JUDUL DOKUMEN */}
                        <div className="doc-header-formal">
                          <div className="arabic title-ar">كَشْفُ دَرَجَاتِ تَحْفِيْظِ الْقُرْآنِ الْكَرِيْمِ</div>
                          <h1 className="doc-title-formal title-rapor-tahfidz">Rapor Tahfidz</h1>
                        </div>

                        {/* SPASI 2 */}
                        <div className="spacer-header-bottom"></div>

                        {/* 3. DATA SANTRI */}
                        <table className="student-info-formal-lg">
                          <tbody>
                            <tr>
                              <td className="info-label">
                                Nama Santri <span className="ar-label-inline">الإسم</span>
                              </td>
                              <td className="info-colon">:</td>
                              <td className="info-val bold">{santri.nama}</td>

                              <td className="info-label">
                                Kelas <span className="ar-label-inline">المستوى</span>
                              </td>
                              <td className="info-colon">:</td>
                              <td className="info-val bold">
                                {KELAS_BILINGUAL[santri.kelas] || santri.kelas}
                              </td>
                            </tr>
                            <tr>
                              <td className="info-label">
                                Nomor Induk <span className="ar-label-inline">رقم القيد</span>
                              </td>
                              <td className="info-colon">:</td>
                              <td className="info-val">{santri.nis || santri.id}</td>

                              <td className="info-label">
                                Semester <span className="ar-label-inline">الفصل</span>
                              </td>
                              <td className="info-colon">:</td>
                              <td className="info-val">
                                {SEMESTER_BILINGUAL[selectedSemester] || selectedSemester || 'Ganjil (الأول)'}
                              </td>
                            </tr>
                            <tr>
                              <td className="info-label">
                                Tahun Pelajaran <span className="ar-label-inline">العام</span>
                              </td>
                              <td className="info-colon">:</td>
                              <td className="info-val">{tahunPelajaran}</td>

                              <td className="info-label">
                                Jumlah Hafalan <span className="ar-label-inline">عدد الحفظ</span>
                              </td>
                              <td className="info-colon">:</td>
                              <td className="info-val bold">
                                {renderJumlahHafalan(santri.jumlahHafalan, calc.count)}
                              </td>
                            </tr>
                          </tbody>
                        </table>

                        {/* 4. TABEL 2 KOLOM VERTIKAL: JUZ 1-15 & 16-30 */}
                        <div className="section-title-formal">
                          <span>A. Capaian Hafalan Al-Qur'an 30 Juz</span>
                        </div>

                        <div className="tabel-split-vertical-wrapper">
                          <div className="tabel-split-col">
                            {renderSplitVerticalTable(santri, 1, 15)}
                          </div>
                          <div className="tabel-split-col">
                            {renderSplitVerticalTable(santri, 16, 30)}
                          </div>
                        </div>

                        {/* 5. RINGKASAN HASIL BELAJAR & PERINGKAT */}
                        <div className="section-title-formal" style={{ marginTop: '2px' }}>
                          <span>B. Ringkasan Hasil Belajar & Peringkat</span>
                        </div>

                        <div className="summary-cards-4col">
                          <div className="summary-card-item">
                            <div className="summary-card-label">
                              <span>Total Nilai</span>
                            </div>
                            <div className="summary-card-val" style={{ color: '#000000' }}>{calc.total}</div>
                          </div>

                          <div className="summary-card-item">
                            <div className="summary-card-label">
                              <span>Nilai Rata-rata</span>
                            </div>
                            <div className="summary-card-val" style={{ color: '#000000', fontWeight: 800 }}>
                              {calc.count > 0 ? calc.rataRata : '—'}
                            </div>
                          </div>

                          <div className="summary-card-item">
                            <div className="summary-card-label">
                              <span>Predikat Akhir</span>
                            </div>
                            <div className="summary-card-val" style={{ color: '#000000', fontSize: '11pt', fontWeight: 800 }}>
                              {calc.count > 0 ? (
                                <span>
                                  <span className="arabic" style={{ fontSize: '12pt', fontWeight: 'bold', color: '#000000' }}>
                                    {calc.predikatAkhir}
                                  </span>
                                  {' '}
                                  <span style={{ fontSize: '8.5pt', fontWeight: 600, color: '#000000', fontFamily: 'Calibri, sans-serif' }}>
                                    ({PREDIKAT_LABEL_ID[calc.predikatAkhir] || calc.predikatAkhir})
                                  </span>
                                </span>
                              ) : '—'}
                            </div>
                          </div>

                          <div className="summary-card-item">
                            <div className="summary-card-label">
                              <span>Peringkat</span>
                            </div>
                            <div className="summary-card-val" style={{ color: '#000000', fontWeight: 800 }}>
                              &nbsp;
                            </div>
                          </div>
                        </div>

                        {/* 6. LEGENDA KRITERIA KELULUSAN */}
                        <div className="legenda-kriteria-horizontal">
                          <div className="legenda-title">
                            <span>Kriteria Kelulusan <span className="arabic">(معيار التقدير)</span>:</span>
                          </div>
                          <div className="legenda-items">
                            <span className="legenda-chip">95–100: <strong className="arabic">ممتاز</strong> (Sangat Baik)</span>
                            <span className="legenda-chip">90–94: <strong className="arabic">جيد جدا</strong> (Baik Sekali)</span>
                            <span className="legenda-chip">85–89: <strong className="arabic">جيد</strong> (Baik)</span>
                            <span className="legenda-chip">80–84: <strong className="arabic">مقبول</strong> (Cukup)</span>
                            <span className="legenda-chip">&lt;80: <strong className="arabic">راسب</strong> (Mengulang)</span>
                          </div>
                        </div>

                        {/* 7. CATATAN */}
                        <div className="catatan-box-formal">
                          <div className="catatan-title-formal">
                            <span>C. Catatan</span>
                          </div>
                          <div className="catatan-content-formal" style={{ fontSize: '9.2pt', lineHeight: 1.35, minHeight: '20px', color: '#000000' }}>
                            {(() => {
                              const { text, doa } = parseCatatan(getCatatanTahfidz(calc.predikatAkhir, santri.catatan));
                              if (!text && !doa) return null;
                              return (
                                <>
                                  {text && <div className="catatan-text-id">{text}</div>}
                                  {doa && (
                                    <div
                                      className="catatan-doa-ar"
                                      dir="rtl"
                                      style={{
                                        textAlign: 'right',
                                        textAlignLast: 'right',
                                        direction: 'rtl',
                                        display: 'block',
                                        width: '100%',
                                        fontFamily: "'Amiri', serif"
                                      }}
                                    >
                                      {doa}
                                    </div>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                          {!getCatatanTahfidz(calc.predikatAkhir, santri.catatan) && <div className="catatan-dotted-line"></div>}
                        </div>

                        {/* SPASI 4 */}
                        <div className="spacer-3" style={{ height: '8px' }}></div>

                        {/* 8. TANDA TANGAN RESMI */}
                        <div className="signature-container-formal">
                          <div className="signature-col-formal">
                            <div className="sig-role-formal">
                              Mengetahui, <span className="arabic">(معرفة)</span>
                            </div>
                            <div className="sig-role-formal bold">
                              Orang Tua / Wali Santri <span className="arabic">(ولي الطالبة)</span>
                            </div>
                            <div className="sig-space-formal"></div>
                            <div className="sig-name-box">
                              <div className="sig-name-ar-spacer">&nbsp;</div>
                              <div className="sig-line-formal">
                                ( <span className="sig-solid-line"></span> )
                              </div>
                            </div>
                          </div>

                          <div className="signature-col-formal">
                            <div className="sig-date-formal">
                              Tulang Bawang, {formattedDate}
                            </div>
                            <div className="sig-role-formal bold">
                              Pembina Tahfidz <span className="arabic">(رئيسة قسم التحفيظ)</span>
                            </div>
                            <div className="sig-space-formal"></div>
                            <div className="sig-name-box">
                              <div className="arabic sig-name-ar">يينى رحمواتـى</div>
                              <div className="sig-name-latin">YENI RAHMAWATI</div>
                            </div>
                          </div>
                        </div>

                        {/* 9. FOOTER DOKUMEN RESMI */}
                        <div className="doc-footer-formal">
                          <span>E-Rapor Tahfidz PPTQ Jamal Yusuf Al-Haddad • Hal. {sIdx + 1} dari {santriKelas.length}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* MODE 2: REKAPITULASI LEGER NILAI & PERINGKAT 1 KELAS */
              <div className="rekap-kelas-a4">
                {/* Kop Pondok */}
                <div className="letterhead-wrapper">
                  <img
                    src="/kop-pondok.png"
                    alt="Pusat Tahfidzul Qur'an Jamal Al-Haddad Tulang Bawang"
                    className="letterhead-img"
                  />
                </div>

                <div className="spacer-header-top"></div>

                {/* Judul Dokumen */}
                <div className="doc-header-formal">
                  <div className="arabic title-ar">كَشْفُ دَرَجَاتِ تَحْفِيْظِ الْقُرْآنِ الْكَرِيْمِ لِجَمِيْعِ الطَّالِبَاتِ</div>
                  <h1 className="doc-title-formal title-rapor-tahfidz">
                    Rekapitulasi Nilai & Peringkat Tahfidz Kelas {selectedKelas}
                  </h1>
                </div>

                <div className="spacer-header-bottom"></div>

                {/* Info Kelas & Periode */}
                <table className="student-info-formal-lg" style={{ marginBottom: '10px' }}>
                  <tbody>
                    <tr>
                      <td className="info-label">Kelas / Tingkat</td>
                      <td className="info-colon">:</td>
                      <td className="info-val bold">{KELAS_BILINGUAL[selectedKelas] || selectedKelas}</td>

                      <td className="info-label">Semester</td>
                      <td className="info-colon">:</td>
                      <td className="info-val bold">{SEMESTER_BILINGUAL[selectedSemester] || selectedSemester}</td>
                    </tr>
                    <tr>
                      <td className="info-label">Tahun Pelajaran</td>
                      <td className="info-colon">:</td>
                      <td className="info-val">{tahunPelajaran}</td>

                      <td className="info-label">Total Santriwati</td>
                      <td className="info-colon">:</td>
                      <td className="info-val bold">{statsKelas.total} Orang</td>
                    </tr>
                  </tbody>
                </table>

                {/* Ringkasan Statistik Kelas */}
                <div className="summary-cards-4col" style={{ marginBottom: '12px' }}>
                  <div className="summary-card-item">
                    <div className="summary-card-label">Santri Dinilai</div>
                    <div className="summary-card-val" style={{ color: '#000000' }}>{statsKelas.countDinilai} / {statsKelas.total}</div>
                  </div>
                  <div className="summary-card-item">
                    <div className="summary-card-label">Rata-rata Kelas</div>
                    <div className="summary-card-val" style={{ color: '#000000' }}>{statsKelas.rataRataKelas}</div>
                  </div>
                  <div className="summary-card-item">
                    <div className="summary-card-label">Nilai Tertinggi</div>
                    <div className="summary-card-val" style={{ color: '#000000' }}>{statsKelas.nilaiTertinggi}</div>
                  </div>
                  <div className="summary-card-item">
                    <div className="summary-card-label">Ketuntasan (≥80)</div>
                    <div className="summary-card-val" style={{ color: '#000000' }}>{statsKelas.persenTuntas}%</div>
                  </div>
                </div>

                {/* Tabel Leger Nilai Kelas */}
                <table className="rekap-table-formal">
                  <thead>
                    <tr>
                      <th style={{ width: '38px' }}>No</th>
                      <th style={{ width: '52px' }}>Rank</th>
                      <th style={{ width: '85px' }}>NIS</th>
                      <th>Nama Santriwati</th>
                      <th style={{ width: '105px' }}>Hafalan Teruji</th>
                      <th style={{ width: '85px' }}>Rata-rata</th>
                      <th style={{ width: '115px' }}>Predikat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {santriKelas.map((santri, idx) => {
                      const isTahsin = Boolean(santri.is_tahsin);
                      const calcTahfidz = santri.calc || hitungRapor(santri.nilaiJuz || {});
                      const calcTahsin = isTahsin ? hitungRaporTahsin(santri.nilaiTahsin || {}) : null;
                      const effectiveCalc = (isTahsin && calcTahsin && calcTahsin.count > 0)
                        ? calcTahsin
                        : calcTahfidz;
                      const isRasib = effectiveCalc.predikatAkhir === 'راسب';

                      return (
                        <tr key={santri.id}>
                          <td style={{ textAlign: 'center', fontWeight: 600, color: '#64748b' }}>
                            {idx + 1}
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 700, fontSize: '8.5pt' }}>
                            {santri.ranking && santri.ranking !== '-' ? (
                              santri.ranking
                            ) : (
                              <span style={{ color: '#94a3b8' }}>—</span>
                            )}
                          </td>
                          <td style={{ fontSize: '8.5pt' }}>{santri.nis || santri.id}</td>
                          <td style={{ fontWeight: 600 }}>
                            <span>{santri.nama}</span>
                            {isTahsin && (
                              <span className="badge-tahsin-tag" title="Program Tahsin Al-Qur'an">
                                [Tahsin]
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 600 }}>
                            {isTahsin ? (
                              santri.jumlahHafalan && String(santri.jumlahHafalan).trim() !== '' ? (
                                <span>{santri.jumlahHafalan}</span>
                              ) : calcTahfidz.count > 0 ? (
                                `${calcTahfidz.count} Juz`
                              ) : (
                                <span style={{ color: '#047857', fontSize: '8.5pt' }}>Tahsin</span>
                              )
                            ) : (
                              calcTahfidz.count > 0 ? `${calcTahfidz.count} Juz` : '—'
                            )}
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 700, color: effectiveCalc.count > 0 ? '#000000' : '#94a3b8' }}>
                            {effectiveCalc.count > 0 ? effectiveCalc.rataRata : '—'}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            {effectiveCalc.count > 0 ? (
                              <span
                                style={{
                                  color: isRasib ? '#dc2626' : '#111827',
                                  fontWeight: isRasib ? 700 : 600,
                                  fontSize: '8pt',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                <strong className="arabic">{effectiveCalc.predikatAkhir}</strong> {(isTahsin ? PREDIKAT_TAHSIN_LABEL_ID : PREDIKAT_LABEL_ID)[effectiveCalc.predikatAkhir] ? `(${(isTahsin ? PREDIKAT_TAHSIN_LABEL_ID : PREDIKAT_LABEL_ID)[effectiveCalc.predikatAkhir]})` : ''}
                              </span>
                            ) : (
                              <span style={{ color: '#94a3b8', fontSize: '8pt' }}>—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Tanda Tangan Formal */}
                <div className="signature-container-formal" style={{ marginTop: '24px' }}>
                  <div className="signature-col-formal">
                    <div className="sig-role-formal">
                      Mengetahui, <span className="arabic">(معرفة)</span>
                    </div>
                    <div className="sig-role-formal bold">
                      Mudir
                    </div>
                    <div className="sig-space-formal"></div>
                    <div className="sig-name-box">
                      <div className="sig-name-ar-spacer">&nbsp;</div>
                      <div className="sig-line-formal">
                        ( <span className="sig-solid-line"></span> )
                      </div>
                    </div>
                  </div>

                  <div className="signature-col-formal">
                    <div className="sig-date-formal">
                      Tulang Bawang, {formattedDate}
                    </div>
                    <div className="sig-role-formal bold">
                      Pembina Tahfidz <span className="arabic">(رئيسة قسم التحفيظ)</span>
                    </div>
                    <div className="sig-space-formal"></div>
                    <div className="sig-name-box">
                      <div className="arabic sig-name-ar">يينى رحمواتـى</div>
                      <div className="sig-name-latin">YENI RAHMAWATI</div>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div className="doc-footer-formal" style={{ marginTop: 'auto' }}>
                  <span>Rekapitulasi E-Rapor Tahfidz PPTQ Jamal Yusuf Al-Haddad • Dicetak pada {new Date().toLocaleDateString('id-ID')}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
