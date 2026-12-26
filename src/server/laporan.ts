import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Galat, wajibSheet, type Pengguna } from './auth';
import { semuaBaris } from './data';
import { angka, format, hariIni, hitung, jumlahKolom, KOLOM, KOLOM_JUMLAH, LABEL_REKAP, namaSheet, statusDana, susun, tanggalSah, tgl } from '@/lib/rumus';

export async function susunLaporan(p: Pengguna, q: URLSearchParams) {
  const mana = q.get('sheet') || 'gabungan', dari = q.get('dari') || null, sampai = q.get('sampai') || null;
  for (const t of [dari, sampai]) if (t && !tanggalSah(t)) throw new Galat(400, 'Tanggal tidak sah.');
  if (dari && sampai && dari > sampai) throw new Galat(400, 'Tanggal awal melewati tanggal akhir.');
  const sheets = mana === 'gabungan' ? p.sheets : [wajibSheet(p, mana)];
  return {
    ...susun((await semuaBaris(sheets)).map(({ id, baris }) => ({ id, data: hitung(baris) })), dari, sampai),
    gabungan: mana === 'gabungan',
    berkas: `Laporan-Penjualan-${mana === 'gabungan' ? 'Gabungan' : namaSheet(mana)}-${dari || sampai ? [dari, sampai].filter(Boolean).join('_sd_') : hariIni()}`,
  };
}
export type Laporan = Awaited<ReturnType<typeof susunLaporan>>;

const logo = () => readFileSync(join(process.cwd(), 'public', 'logo.png'));
const NAVY = 'FF001F54', KUNING = 'FFFFD966';

export async function keExcel(l: Laporan): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ANUGRAH JAYA';
  const gambar = wb.addImage({ base64: logo().toString('base64'), extension: 'png' });
  const tipis = { style: 'thin' as const, color: { argb: 'FFBFBFBF' } };
  const kotak = { top: tipis, left: tipis, bottom: tipis, right: tipis };
  const FMT = { rp: '"Rp"* #,##0;[Red]"Rp"* -#,##0;"Rp"* "-"', desimal: '#,##0.0#', angka: '#,##0', teks: '@', tanggal: 'dd/mm/yyyy' };
  const kop = (ws: ExcelJS.Worksheet, judul: string) => {
    ws.addImage(gambar, { tl: { col: 0, row: 0 }, ext: { width: 88, height: 62 } });
    ws.getCell('C1').value = 'CV ANUGRAH JAYA'; ws.getCell('C1').font = { bold: true, size: 18, color: { argb: 'FFE00000' } };
    ws.getCell('C2').value = judul; ws.getCell('C2').font = { bold: true, size: 12, color: { argb: NAVY } };
    ws.getCell('C3').value = `Periode: ${l.periode}`;
    ws.getRow(1).height = 26;
  };
  const kepala = (r: ExcelJS.Row) => { r.height = 20; r.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: KUNING } }; c.font = { bold: true, color: { argb: NAVY } };
    c.alignment = { horizontal: 'center', vertical: 'middle' }; c.border = kotak; }); };

  // Tata letak mengikuti FORMAT LAPORAN PENJUALAN: judul kolom di baris 5, data mulai baris 6.
  for (const b of l.bagian) {
    const ws = wb.addWorksheet(b.nama.toUpperCase(), {
      views: [{ state: 'frozen', xSplit: 7, ySplit: 5 }],
      pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '5:5', margins: { left: 0.25, right: 0.25, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } },
    });
    ws.columns = KOLOM.map((k) => ({ width: Math.max(6, k.lebar / 6.6) }));
    kop(ws, `Laporan Penjualan ${b.nama}`);
    ws.getRow(5).values = KOLOM.map((k) => k.judul);
    kepala(ws.getRow(5));
    b.baris.forEach((x, i) => {
      const n = 6 + i;
      KOLOM.forEach((k, c) => {
        const cell = ws.getCell(n, c + 1), v = x[k.key] as string | number | null;
        cell.border = kotak; cell.numFmt = FMT[k.jenis];
        if (['D', 'E', 'F'].includes(k.huruf)) cell.alignment = { horizontal: 'center' };
        if (v === null) return;
        const dana = k.key === 'transfer' || k.key === 'giro' ? statusDana(b.sheet, x, k.key) : null;
        if (dana && dana.s !== 'setuju') cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: dana.s === 'tolak' ? 'FFFFC9C4' : 'FFFFE8BF' } };
        if (k.jenis === 'tanggal') cell.value = new Date(v + 'T00:00:00Z');
        else if (k.huruf === 'H') cell.value = b.nyambung.has(x.id) ? { formula: `L${n - 1}`, result: v as number } : v;
        else if (k.rumus && !k.field && k.huruf !== 'D') cell.value = { formula: k.rumus(n).slice(1), result: v as number };
        else cell.value = v;
      });
    });
    const akhir = 5 + b.baris.length, t = ws.getRow(akhir + 1);
    KOLOM.forEach((k, c) => {
      const cell = t.getCell(c + 1);
      cell.border = kotak; cell.font = { bold: true, color: { argb: NAVY } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F4FA' } };
      if (k.huruf === 'G') cell.value = 'TOTAL';
      if (b.baris.length && KOLOM_JUMLAH.includes(k.key)) {
        cell.numFmt = FMT[k.jenis];
        cell.value = { formula: `SUM(${k.huruf}6:${k.huruf}${akhir})`, result: jumlahKolom(b.baris, k.key) };
      }
    });
  }

  const ws = wb.addWorksheet('REKAP', { pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToHeight: 0 } });
  kop(ws, 'Rekapitulasi');
  ws.columns = [{ width: 24 }, ...Array(9).fill({ width: 20 })];
  ws.getRow(5).values = ['Ringkasan', ...l.bagian.map((b) => b.nama), ...(l.gabungan ? ['Gabungan'] : [])];
  kepala(ws.getRow(5));
  LABEL_REKAP.forEach((k, i) => {
    const r = ws.getRow(6 + i);
    r.values = [k.label, ...l.bagian.map((b) => b.rekap[k.key] ?? ''), ...(l.gabungan ? [l.total[k.key] ?? ''] : [])];
    r.eachCell((c, n) => { c.border = kotak; if (n > 1) c.numFmt = FMT[k.jenis]; });
  });
  let n = 7 + LABEL_REKAP.length;
  const tabel = (judul: string, kepalaTabel: string[], rows: (string | number | Date | null)[][], f: string[]) => {
    ws.getCell(n, 1).value = judul; ws.getCell(n, 1).font = { bold: true, size: 12, color: { argb: NAVY } };
    ws.getRow(n + 1).values = kepalaTabel; kepala(ws.getRow(n + 1));
    rows.forEach((v, i) => { const r = ws.getRow(n + 2 + i); v.forEach((x, c) => { const cell = r.getCell(c + 1); cell.value = x; cell.numFmt = f[c]; cell.border = kotak; }); });
    n += rows.length + 4;
  };
  const tg = (s: string | null) => (s ? new Date(s + 'T00:00:00Z') : null);
  tabel('Rekap harian', ['Tanggal', 'Cabang', 'Transaksi', 'Kg', 'Penjualan', 'Cash', 'Transfer', 'Cek/Giro', 'Sisa', 'Fee'],
    l.harian.map((h) => [tg(h.tanggal), namaSheet(h.sheet), h.transaksi, h.kg, h.jual, h.cash, h.transfer, h.giro, h.sisa, h.fee]),
    [FMT.tanggal, FMT.teks, FMT.angka, FMT.desimal, FMT.rp, FMT.rp, FMT.rp, FMT.rp, FMT.rp, FMT.rp]);
  tabel('Piutang pelanggan', ['Nama', 'Cabang', 'Nota terakhir', 'Sisa piutang'], l.piutang.map((x) => [x.nama, namaSheet(x.sheet), tg(x.tanggal), x.sisa]), [FMT.teks, FMT.teks, FMT.tanggal, FMT.rp]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function kePdf(l: Laporan): Promise<Buffer> {
  const d = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const img = 'data:image/png;base64,' + logo().toString('base64');
  const W = d.internal.pageSize.getWidth(), M = 6;
  const navy: [number, number, number] = [0, 31, 84], kuning: [number, number, number] = [255, 217, 102];
  const kop = (judul: string) => {
    d.addImage(img, 'PNG', M, 5, 21, 14.9, 'logo', 'FAST');
    d.setTextColor(...navy).setFont('helvetica', 'bold').setFontSize(13).text(judul, M + 25, 11);
    d.setFont('helvetica', 'normal').setFontSize(8.5).text(`Periode: ${l.periode}`, M + 25, 16);
  };
  const lebarTotal = KOLOM.reduce((s, k) => s + k.lebar, 0);
  l.bagian.forEach((b, i) => {
    if (i) d.addPage();
    kop(`Laporan Penjualan ${b.nama}`);
    autoTable(d, {
      startY: 22, margin: { left: M, right: M, top: 8, bottom: 9 }, theme: 'grid', showFoot: 'lastPage',
      head: [KOLOM.map((k) => k.judul)],
      body: b.baris.map((x) => KOLOM.map((k) => angka(x[k.key] as any, k.jenis))),
      foot: [KOLOM.map((k) => (k.huruf === 'G' ? 'TOTAL' : KOLOM_JUMLAH.includes(k.key) ? angka(jumlahKolom(b.baris, k.key), k.jenis) : ''))],
      styles: { fontSize: 6.3, cellPadding: { horizontal: 0.7, vertical: 0.9 }, lineColor: [200, 205, 215], lineWidth: 0.1, textColor: 25, overflow: 'linebreak' },
      headStyles: { fillColor: kuning, textColor: navy, halign: 'center', valign: 'middle', fontStyle: 'bold' },
      footStyles: { fillColor: [241, 244, 250], textColor: navy, fontStyle: 'bold', halign: 'right' },
      columnStyles: Object.fromEntries(KOLOM.map((k, c) => [c, { cellWidth: ((W - 2 * M) * k.lebar) / lebarTotal, halign: k.huruf === 'G' ? 'left' : k.jenis === 'teks' || k.jenis === 'tanggal' || k.huruf === 'F' ? 'center' : 'right' }])),
    });
  });
  d.addPage();
  kop(l.gabungan ? 'Rekapitulasi Gabungan' : `Rekapitulasi ${l.bagian[0].nama}`);
  const gaya = { margin: { left: M, right: M, top: 8, bottom: 9 }, theme: 'grid' as const, styles: { fontSize: 8, cellPadding: 1.3, lineColor: [200, 205, 215] as [number, number, number], lineWidth: 0.1, textColor: 25 }, headStyles: { fillColor: kuning, textColor: navy, halign: 'center' as const } };
  const kanan = (dari: number, sampai: number) => Object.fromEntries(Array.from({ length: sampai - dari }, (_, i) => [i + dari, { halign: 'right' as const }]));
  autoTable(d, { ...gaya, startY: 22, columnStyles: kanan(1, 5),
    head: [['Ringkasan', ...l.bagian.map((b) => b.nama), ...(l.gabungan ? ['Gabungan'] : [])]],
    body: LABEL_REKAP.map((k) => [k.label, ...l.bagian.map((b) => format(b.rekap[k.key], k.jenis)), ...(l.gabungan ? [format(l.total[k.key], k.jenis)] : [])]) });
  if (l.piutang.length) autoTable(d, { ...gaya, startY: (d as any).lastAutoTable.finalY + 7, columnStyles: kanan(3, 4), head: [['Piutang pelanggan', 'Cabang', 'Nota terakhir', 'Sisa piutang']], body: l.piutang.map((x) => [x.nama, namaSheet(x.sheet), tgl(x.tanggal), format(x.sisa, 'rp')]) });
  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) { d.setPage(i); d.setFont('helvetica', 'normal').setFontSize(7).setTextColor(110); d.text(`Halaman ${i} dari ${n}`, W - M, d.internal.pageSize.getHeight() - 4, { align: 'right' }); d.text('ANUGRAH JAYA - Sistem Informasi Laporan Penjualan', M, d.internal.pageSize.getHeight() - 4); }
  return Buffer.from(d.output('arraybuffer'));
}
