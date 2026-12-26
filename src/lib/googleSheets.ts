import {
  JenisBansos,
  KlasterUsaha,
  KpmRecord,
  StatusVerifikasi,
} from '../types/kpm';
import { getTotalPendapatanKeluarga } from './formatters';
import { GoogleApiError } from './googleDrive';
import { clearCachedAccessToken } from './googleAuth';

export const DEFAULT_SHEET_TITLE = 'Database KPM PKH Graduasi Usaha';
export const DEFAULT_TAB_NAME = 'Data KPM';

export const SHEET_HEADERS = [
  'ID_DATA',
  'TANGGAL_INPUT',
  'NAMA_PENDAMPING',
  'BULAN_AKTIF_USULAN',
  'NAMA_KPM',
  'NIK',
  'NO_KK',
  'USIA',
  'TAHUN_KEPESERTAAN_BANSOS',
  'KABUPATEN_KOTA',
  'KECAMATAN',
  'DESA_KELURAHAN',
  'KLASTER_USAHA',
  'PRODUK_USAHA',
  'MULAI_USAHA',
  'PENDAPATAN_KOTOR',
  'PENDAPATAN_BERSIH',
  'PENDAPATAN_LUAR_USAHA',
  'TOTAL_PENDAPATAN_KELUARGA',
  'BANSOS_DITERIMA',
  'GEOTAG',
  'LINK_FOTO_DRIVE',
  'DRIVE_FILE_ID',
  'KETERANGAN',
  'STATUS_VERIFIKASI',
  'CATATAN_VERIFIKASI',
  'NAMA_USAHA_MERK',
  'NO_WHATSAPP',
] as const;

async function sheetsFetch(url: string, accessToken: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    clearCachedAccessToken();
    throw new GoogleApiError('Sesi Google Anda berakhir. Silakan masuk kembali.', 401);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let message = `Permintaan Google Sheets gagal (${res.status})`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed?.error?.message) {
        message = parsed.error.message;
      }
    } catch {
      // ignore parse failure
    }
    throw new GoogleApiError(message, res.status);
  }

  return res;
}

function escapeSheetName(sheetName: string): string {
  return `'${sheetName.replace(/'/g, "''")}'`;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  sheets: { sheetId: number; title: string }[];
}

export async function inspectSpreadsheet(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMeta> {
  const res = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );
  const data = await res.json();
  const sheets = Array.isArray(data.sheets)
    ? data.sheets.map((s: { properties: { sheetId: number; title: string } }) => ({
        sheetId: s.properties.sheetId,
        title: s.properties.title,
      }))
    : [];

  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || DEFAULT_SHEET_TITLE,
    sheets,
  };
}

export async function createDatabaseSpreadsheet(
  accessToken: string,
  title: string = DEFAULT_SHEET_TITLE
): Promise<{ spreadsheetId: string; title: string; sheetName: string; sheetId: number }> {
  const res = await sheetsFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        properties: {
          title,
          locale: 'id_ID',
        },
        sheets: [
          {
            properties: {
              title: DEFAULT_TAB_NAME,
              gridProperties: {
                frozenRowCount: 1,
                columnCount: SHEET_HEADERS.length,
              },
            },
          },
        ],
      }),
    }
  );

  const created = await res.json();
  const spreadsheetId = created.spreadsheetId as string;
  const sheetId = created.sheets?.[0]?.properties?.sheetId ?? 0;

  await writeHeadersAndStyle(accessToken, spreadsheetId, DEFAULT_TAB_NAME, sheetId);

  return {
    spreadsheetId,
    title: created.properties?.title || title,
    sheetName: DEFAULT_TAB_NAME,
    sheetId,
  };
}

export async function writeHeadersAndStyle(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  sheetId?: number
): Promise<void> {
  const range = `${escapeSheetName(sheetName)}!A1:AB1`;
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        range,
        majorDimension: 'ROWS',
        values: [[...SHEET_HEADERS]],
      }),
    }
  );

  if (typeof sheetId === 'number') {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requests: [
            {
              repeatCell: {
                range: {
                  sheetId,
                  startRowIndex: 0,
                  endRowIndex: 1,
                  startColumnIndex: 0,
                  endColumnIndex: SHEET_HEADERS.length,
                },
                cell: {
                  userEnteredFormat: {
                    backgroundColor: { red: 0.05, green: 0.43, blue: 0.32 },
                    textFormat: {
                      foregroundColor: { red: 1, green: 1, blue: 1 },
                      bold: true,
                    },
                  },
                },
                fields: 'userEnteredFormat(backgroundColor,textFormat)',
              },
            },
            {
              updateSheetProperties: {
                properties: {
                  sheetId,
                  gridProperties: { frozenRowCount: 1 },
                },
                fields: 'gridProperties.frozenRowCount',
              },
            },
          ],
        }),
      }
    ).catch(() => {
      // Styling failure is non-fatal
    });
  }
}

export async function ensureSheetHeaders(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  sheetId?: number
): Promise<void> {
  const range = `${escapeSheetName(sheetName)}!A1:AB1`;
  const res = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}`,
    accessToken
  );
  const data = await res.json();
  const firstRow = data.values?.[0];
  if (!Array.isArray(firstRow) || firstRow.length === 0) {
    await writeHeadersAndStyle(accessToken, spreadsheetId, sheetName, sheetId);
    return;
  }
  const missingUpdates: { colRange: string; value: string }[] = [];
  if (firstRow.length < 27 || !String(firstRow[26] || '').trim()) {
    missingUpdates.push({
      colRange: `${escapeSheetName(sheetName)}!AA1`,
      value: 'NAMA_USAHA_MERK',
    });
  }
  if (firstRow.length < 28 || !String(firstRow[27] || '').trim()) {
    missingUpdates.push({
      colRange: `${escapeSheetName(sheetName)}!AB1`,
      value: 'NO_WHATSAPP',
    });
  }
  for (const upd of missingUpdates) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(upd.colRange)}?valueInputOption=RAW`,
      accessToken,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          range: upd.colRange,
          majorDimension: 'ROWS',
          values: [[upd.value]],
        }),
      }
    );
  }
}

function recordToRow(record: KpmRecord): (string | number)[] {
  const totalPendapatan = getTotalPendapatanKeluarga(record);
  return [
    record.idData,
    record.tanggalInput,
    record.namaPendamping,
    record.bulanAktifUsulan,
    record.nama,
    record.nik,
    record.noKk,
    record.usia === '' ? '' : Number(record.usia),
    record.tahunKepesertaan === '' ? '' : Number(record.tahunKepesertaan),
    record.kabupatenKota,
    record.kecamatan,
    record.desaKelurahan,
    record.klasterUsaha,
    record.produkUsaha,
    record.mulaiUsaha,
    record.pendapatanKotor === '' ? 0 : Number(record.pendapatanKotor),
    record.pendapatanBersih === '' ? 0 : Number(record.pendapatanBersih),
    record.pendapatanLuarUsaha === '' ? 0 : Number(record.pendapatanLuarUsaha),
    totalPendapatan,
    record.bansosDiterima.join(', '),
    record.geotagText,
    record.linkFotoDrive,
    record.driveFileId,
    record.keterangan,
    record.statusVerifikasi,
    record.catatanVerifikasi,
    record.namaUsaha || '',
    record.noWhatsapp || '',
  ];
}

function parseNumberCell(val: unknown): number | '' {
  if (val === undefined || val === null || val === '') return '';
  const cleaned = String(val).replace(/[^\d.-]/g, '');
  if (!cleaned) return '';
  const num = Number(cleaned);
  return Number.isNaN(num) ? '' : num;
}

function rowToRecord(row: unknown[], rowIndex: number): KpmRecord {
  const cell = (idx: number): string =>
    row[idx] !== undefined && row[idx] !== null ? String(row[idx]).trim() : '';

  const bansosRaw = cell(19);
  const bansosList = bansosRaw
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is JenisBansos =>
      s === 'PKH' || s === 'Sembako' || s === 'ATENSI'
    );

  const statusRaw = cell(24);
  const validStatus: StatusVerifikasi =
    statusRaw === 'Terverifikasi Lapangan' ||
    statusRaw === 'Perlu Perbaikan' ||
    statusRaw === 'Layak Graduasi'
      ? statusRaw
      : 'Menunggu Verifikasi';

  return {
    idData: cell(0) || `ROW-${rowIndex}`,
    rowIndex,
    tanggalInput: cell(1),
    namaPendamping: cell(2),
    bulanAktifUsulan: cell(3),
    nama: cell(4),
    nik: cell(5),
    noKk: cell(6),
    noWhatsapp: cell(27),
    usia: parseNumberCell(row[7]),
    tahunKepesertaan: parseNumberCell(row[8]),
    kabupatenKota: cell(9),
    kecamatan: cell(10),
    desaKelurahan: cell(11),
    klasterUsaha: (cell(12) as KlasterUsaha | '') || '',
    namaUsaha: cell(26),
    produkUsaha: cell(13),
    mulaiUsaha: cell(14),
    pendapatanKotor: parseNumberCell(row[15]),
    pendapatanBersih: parseNumberCell(row[16]),
    pendapatanLuarUsaha: parseNumberCell(row[17]),
    bansosDiterima: bansosList,
    geotagText: cell(20),
    linkFotoDrive: cell(21),
    driveFileId: cell(22),
    keterangan: cell(23),
    statusVerifikasi: validStatus,
    catatanVerifikasi: cell(25),
  };
}

export async function fetchKpmRecords(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string
): Promise<KpmRecord[]> {
  const range = `${escapeSheetName(sheetName)}!A2:AB`;
  const res = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE`,
    accessToken
  );
  const data = await res.json();
  const rows: unknown[][] = Array.isArray(data.values) ? data.values : [];
  return rows
    .map((row, idx) => rowToRecord(row, idx + 2))
    .filter((rec) => rec.nama !== '' || rec.nik !== '');
}

export async function appendKpmRecord(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  record: KpmRecord
): Promise<void> {
  const range = `${escapeSheetName(sheetName)}!A:AB`;
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: [recordToRow(record)],
      }),
    }
  );
}

export async function updateKpmRecord(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  record: KpmRecord
): Promise<void> {
  if (!record.rowIndex) {
    throw new Error('Nomor baris spreadsheet tidak ditemukan.');
  }
  const range = `${escapeSheetName(sheetName)}!A${record.rowIndex}:AB${record.rowIndex}`;
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        range,
        majorDimension: 'ROWS',
        values: [recordToRow(record)],
      }),
    }
  );
}

export async function deleteKpmRow(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  rowIndex: number
): Promise<void> {
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: rowIndex - 1,
                endIndex: rowIndex,
              },
            },
          },
        ],
      }),
    }
  );
}
