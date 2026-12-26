import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const SUBMISSIONS_FILE = path.resolve(DATA_DIR, 'submissions.json');
const CONFIG_FILE = path.resolve(DATA_DIR, 'config.json');

const ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || 'androsendy@gmail.com'
)
  .trim()
  .toLowerCase();

const ALLOWED_KLASTER = new Set([
  'Makanan & Minuman',
  'Kerajinan & Jahit',
  'Jasa & Perdagangan',
  'Pertanian',
  'Peternakan',
]);

const ALLOWED_BANSOS = new Set(['PKH', 'Sembako', 'ATENSI']);

const KABUPATEN_LOCKED = 'Kab. Sukoharjo';
const KECAMATAN_LOCKED = 'Baki';

interface StoredConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetName: string;
  driveFolderId: string;
  driveFolderName: string;
  defaultPendamping: string;
  defaultKabupaten: string;
  activeBulanUsulan: string;
}

interface StoredSubmission {
  idData: string;
  tanggalInput: string;
  namaPendamping: string;
  bulanAktifUsulan: string;
  nama: string;
  nik: string;
  noKk: string;
  noWhatsapp: string;
  usia: number;
  tahunKepesertaan: number;
  kabupatenKota: string;
  kecamatan: string;
  desaKelurahan: string;
  klasterUsaha: string;
  namaUsaha: string;
  produkUsaha: string;
  mulaiUsaha: string;
  pendapatanKotor: number;
  pendapatanBersih: number;
  pendapatanLuarUsaha: number;
  bansosDiterima: string[];
  geotagText: string;
  keterangan: string;
  photoFileName: string;
  syncStatus: 'pending' | 'synced';
  syncedAt: string;
  driveFileId: string;
  linkFotoDrive: string;
}

const DEFAULT_STORED_CONFIG: StoredConfig = {
  spreadsheetId: '',
  spreadsheetTitle: '',
  sheetName: '',
  driveFolderId: '',
  driveFolderName: 'Foto Usaha KPM PKH Graduasi',
  defaultPendamping: '',
  defaultKabupaten: KABUPATEN_LOCKED,
  activeBulanUsulan: '',
};

function ensureDataDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureDataDirs();
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

// Short-lived in-memory cache of verified Google access tokens
const tokenCache = new Map<
  string,
  { email: string; expiresAt: number }
>();

interface AuthenticatedRequest extends Request {
  adminEmail?: string;
}

async function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({ error: 'Token akses Google diperlukan.' });
    return;
  }

  const token = match[1].trim();
  if (!token) {
    res.status(401).json({ error: 'Token akses tidak valid.' });
    return;
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const cached = tokenCache.get(tokenHash);
  if (cached && cached.expiresAt > Date.now()) {
    if (cached.email !== ADMIN_EMAIL) {
      res.status(403).json({
        error: `Akses ditolak. Akun (${cached.email}) bukan admin yang terdaftar.`,
      });
      return;
    }
    req.adminEmail = cached.email;
    next();
    return;
  }

  try {
    const infoRes = await fetch(
      'https://www.googleapis.com/oauth2/v3/userinfo',
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (!infoRes.ok) {
      res.status(401).json({
        error: 'Sesi Google tidak valid atau telah berakhir. Silakan masuk ulang.',
      });
      return;
    }

    const userInfo = (await infoRes.json()) as {
      email?: string;
      email_verified?: boolean;
    };

    const email = (userInfo.email || '').trim().toLowerCase();
    if (!email || !userInfo.email_verified) {
      res.status(403).json({ error: 'Email akun Google belum terverifikasi.' });
      return;
    }

    tokenCache.set(tokenHash, {
      email,
      expiresAt: Date.now() + 60_000,
    });

    if (email !== ADMIN_EMAIL) {
      res.status(403).json({
        error: `Akses ditolak. Hanya akun admin (${ADMIN_EMAIL}) yang diizinkan mengelola rekap & pengaturan Google.`,
      });
      return;
    }

    req.adminEmail = email;
    next();
  } catch {
    res.status(502).json({
      error: 'Gagal memverifikasi sesi akun Google.',
    });
  }
}

function detectImageExtension(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return 'png';
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function sanitizeText(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function startServer() {
  ensureDataDirs();
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // Public non-sensitive configuration for KPM self-submission form
  app.get('/api/public/config', (_req: Request, res: Response) => {
    const cfg = readJsonFile<StoredConfig>(CONFIG_FILE, DEFAULT_STORED_CONFIG);
    res.json({
      defaultKabupaten: KABUPATEN_LOCKED,
      defaultPendamping: cfg.defaultPendamping || '',
      activeBulanUsulan: cfg.activeBulanUsulan || '',
    });
  });

  // Public self-submission endpoint for KPM (no login required)
  app.post('/api/public/submissions', (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const nama = sanitizeText(body.nama, 120);
      const nik = sanitizeText(body.nik, 16).replace(/\D/g, '');
      const noKk = sanitizeText(body.noKk, 16).replace(/\D/g, '');
      const rawWaDigits = sanitizeText(body.noWhatsapp, 20).replace(/\D/g, '');
      const noWhatsapp = rawWaDigits.startsWith('8')
        ? `0${rawWaDigits}`.slice(0, 15)
        : rawWaDigits.slice(0, 15);
      const usia = Number(body.usia);
      const tahunKepesertaan = Number(body.tahunKepesertaan);
      const kabupatenKota = KABUPATEN_LOCKED;
      const kecamatan = KECAMATAN_LOCKED;
      const desaKelurahan = sanitizeText(body.desaKelurahan, 100);
      const klasterUsaha = sanitizeText(body.klasterUsaha, 60);
      const namaUsaha = sanitizeText(body.namaUsaha, 120);
      const produkUsaha = sanitizeText(body.produkUsaha, 120);
      const mulaiUsaha = sanitizeText(body.mulaiUsaha, 20);
      const pendapatanKotor = Number(body.pendapatanKotor);
      const pendapatanBersih = Number(body.pendapatanBersih);
      const pendapatanLuarUsaha = Number(body.pendapatanLuarUsaha);
      const namaPendamping = sanitizeText(body.namaPendamping, 120);
      const serverCfg = readJsonFile<StoredConfig>(
        CONFIG_FILE,
        DEFAULT_STORED_CONFIG
      );
      const bulanAktifUsulan =
        serverCfg.activeBulanUsulan ||
        sanitizeText(body.bulanAktifUsulan, 40);
      const geotagText = sanitizeText(body.geotagText, 60);
      const keterangan = sanitizeText(body.keterangan, 1000);

      const rawBansos = Array.isArray(body.bansosDiterima)
        ? body.bansosDiterima
        : [];
      const bansosDiterima = rawBansos
        .filter((b): b is string => typeof b === 'string' && ALLOWED_BANSOS.has(b));

      const currentYear = new Date().getFullYear();

      if (!nama) {
        res.status(400).json({ error: 'Nama KPM wajib diisi.' });
        return;
      }
      if (!/^\d{16}$/.test(nik)) {
        res.status(400).json({ error: 'NIK harus tepat 16 digit angka.' });
        return;
      }
      if (!/^\d{16}$/.test(noKk)) {
        res.status(400).json({ error: 'No. KK harus tepat 16 digit angka.' });
        return;
      }
      if (!/^(0|62)8\d{7,12}$/.test(noWhatsapp)) {
        res.status(400).json({
          error: 'Nomor WhatsApp tidak valid. Contoh: 081234567890.',
        });
        return;
      }
      if (!Number.isInteger(usia) || usia < 19 || usia > 64) {
        res.status(400).json({ error: 'Usia harus berada pada rentang 19–64 tahun.' });
        return;
      }
      if (
        !Number.isInteger(tahunKepesertaan) ||
        tahunKepesertaan < 2007 ||
        tahunKepesertaan > currentYear
      ) {
        res.status(400).json({ error: 'Tahun kepesertaan bansos tidak valid.' });
        return;
      }
      if (!kabupatenKota || !kecamatan || !desaKelurahan) {
        res.status(400).json({ error: 'Alamat Kabupaten/Kota, Kecamatan, dan Desa/Kelurahan wajib diisi.' });
        return;
      }
      if (!ALLOWED_KLASTER.has(klasterUsaha)) {
        res.status(400).json({ error: 'Klaster usaha tidak valid.' });
        return;
      }
      if (!namaUsaha) {
        res.status(400).json({ error: 'Nama usaha / nama merk wajib diisi.' });
        return;
      }
      if (!produkUsaha || !mulaiUsaha) {
        res.status(400).json({ error: 'Produk usaha dan mulai usaha wajib diisi.' });
        return;
      }
      if (
        !Number.isFinite(pendapatanKotor) ||
        pendapatanKotor < 0 ||
        !Number.isFinite(pendapatanBersih) ||
        pendapatanBersih < 0 ||
        pendapatanBersih > pendapatanKotor ||
        !Number.isFinite(pendapatanLuarUsaha) ||
        pendapatanLuarUsaha < 0
      ) {
        res.status(400).json({
          error: 'Data pendapatan tidak valid (pendapatan bersih tidak boleh melebihi omzet).',
        });
        return;
      }
      if (bansosDiterima.length === 0) {
        res.status(400).json({ error: 'Pilih minimal satu bansos yang diterima.' });
        return;
      }
      if (!namaPendamping || !bulanAktifUsulan) {
        res.status(400).json({ error: 'Nama pendamping dan bulan aktif usulan wajib diisi.' });
        return;
      }

      const now = new Date();
      const idData = `KPM-${now.getFullYear()}${String(
        now.getMonth() + 1
      ).padStart(2, '0')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      let photoFileName = '';
      if (typeof body.photoDataUrl === 'string' && body.photoDataUrl.trim()) {
        const b64Match = body.photoDataUrl.match(
          /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/
        );
        if (!b64Match) {
          res.status(400).json({ error: 'Format foto tidak didukung.' });
          return;
        }
        const buffer = Buffer.from(b64Match[1], 'base64');
        if (buffer.byteLength > 3 * 1024 * 1024) {
          res.status(400).json({ error: 'Ukuran foto maksimal 3 MB.' });
          return;
        }
        const ext = detectImageExtension(buffer);
        if (!ext) {
          res.status(400).json({ error: 'File gambar tidak valid.' });
          return;
        }
        photoFileName = `${idData}_${Date.now()}.${ext}`;
        const destPath = path.resolve(UPLOADS_DIR, photoFileName);
        if (!destPath.startsWith(UPLOADS_DIR + path.sep)) {
          res.status(400).json({ error: 'Nama file tidak valid.' });
          return;
        }
        fs.writeFileSync(destPath, buffer);
      }

      const newSubmission: StoredSubmission = {
        idData,
        tanggalInput: now.toISOString(),
        namaPendamping,
        bulanAktifUsulan,
        nama,
        nik,
        noKk,
        noWhatsapp,
        usia,
        tahunKepesertaan,
        kabupatenKota,
        kecamatan,
        desaKelurahan,
        klasterUsaha,
        namaUsaha,
        produkUsaha,
        mulaiUsaha,
        pendapatanKotor,
        pendapatanBersih,
        pendapatanLuarUsaha,
        bansosDiterima,
        geotagText,
        keterangan,
        photoFileName,
        syncStatus: 'pending',
        syncedAt: '',
        driveFileId: '',
        linkFotoDrive: '',
      };

      const existing = readJsonFile<StoredSubmission[]>(SUBMISSIONS_FILE, []);
      existing.push(newSubmission);
      writeJsonAtomic(SUBMISSIONS_FILE, existing);

      res.status(201).json({
        idData,
        tanggalInput: newSubmission.tanggalInput,
        nama: newSubmission.nama,
        message: 'Usulan graduasi mandiri Anda berhasil dikirim.',
      });
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan usulan.' });
    }
  });

  // Admin-only routes
  app.get(
    '/api/admin/config',
    requireAdminAuth,
    (_req: AuthenticatedRequest, res: Response) => {
      const cfg = readJsonFile<StoredConfig>(CONFIG_FILE, DEFAULT_STORED_CONFIG);
      res.json(cfg);
    }
  );

  app.put(
    '/api/admin/config',
    requireAdminAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as Partial<StoredConfig>;
      const current = readJsonFile<StoredConfig>(
        CONFIG_FILE,
        DEFAULT_STORED_CONFIG
      );
      const next: StoredConfig = {
        spreadsheetId: sanitizeText(
          body.spreadsheetId ?? current.spreadsheetId,
          120
        ),
        spreadsheetTitle: sanitizeText(
          body.spreadsheetTitle ?? current.spreadsheetTitle,
          160
        ),
        sheetName: sanitizeText(body.sheetName ?? current.sheetName, 100),
        driveFolderId: sanitizeText(
          body.driveFolderId ?? current.driveFolderId,
          120
        ),
        driveFolderName: sanitizeText(
          body.driveFolderName ?? current.driveFolderName,
          120
        ),
        defaultPendamping: sanitizeText(
          body.defaultPendamping ?? current.defaultPendamping,
          120
        ),
        defaultKabupaten: KABUPATEN_LOCKED,
        activeBulanUsulan: sanitizeText(
          body.activeBulanUsulan ?? current.activeBulanUsulan,
          40
        ),
      };
      writeJsonAtomic(CONFIG_FILE, next);
      res.json(next);
    }
  );

  app.get(
    '/api/admin/submissions',
    requireAdminAuth,
    (_req: AuthenticatedRequest, res: Response) => {
      const list = readJsonFile<StoredSubmission[]>(SUBMISSIONS_FILE, []);
      res.json(list);
    }
  );

  app.post(
    '/api/admin/submissions/:idData/synced',
    requireAdminAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { idData } = req.params;
      const body = req.body as { driveFileId?: string; linkFotoDrive?: string };
      const list = readJsonFile<StoredSubmission[]>(SUBMISSIONS_FILE, []);
      const idx = list.findIndex((s) => s.idData === idData);
      if (idx === -1) {
        res.status(404).json({ error: 'Data usulan tidak ditemukan.' });
        return;
      }

      list[idx] = {
        ...list[idx],
        syncStatus: 'synced',
        syncedAt: new Date().toISOString(),
        driveFileId: sanitizeText(body.driveFileId, 160),
        linkFotoDrive: sanitizeText(body.linkFotoDrive, 300),
      };
      writeJsonAtomic(SUBMISSIONS_FILE, list);
      res.json(list[idx]);
    }
  );

  app.delete(
    '/api/admin/submissions/:idData',
    requireAdminAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { idData } = req.params;
      const list = readJsonFile<StoredSubmission[]>(SUBMISSIONS_FILE, []);
      const target = list.find((s) => s.idData === idData);
      if (!target) {
        res.status(404).json({ error: 'Data usulan tidak ditemukan.' });
        return;
      }
      if (target.photoFileName) {
        const photoPath = path.resolve(UPLOADS_DIR, target.photoFileName);
        if (
          photoPath.startsWith(UPLOADS_DIR + path.sep) &&
          fs.existsSync(photoPath)
        ) {
          fs.unlinkSync(photoPath);
        }
      }
      const next = list.filter((s) => s.idData !== idData);
      writeJsonAtomic(SUBMISSIONS_FILE, next);
      res.json({ ok: true });
    }
  );

  app.get(
    '/api/admin/uploads/:fileName',
    requireAdminAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const { fileName } = req.params;
      if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(fileName)) {
        res.status(400).json({ error: 'Nama file tidak valid.' });
        return;
      }
      const filePath = path.resolve(UPLOADS_DIR, fileName);
      if (!filePath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(403).json({ error: 'Akses file ditolak.' });
        return;
      }
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Foto tidak ditemukan.' });
        return;
      }
      res.sendFile(filePath);
    }
  );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
