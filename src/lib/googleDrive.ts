import { clearCachedAccessToken } from './googleAuth';

const FOLDER_NAME = 'Foto Usaha KPM PKH Graduasi';

export class GoogleApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'GoogleApiError';
    this.status = status;
  }
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit) {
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
    let message = `Permintaan Google Drive gagal (${res.status})`;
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

export async function ensurePhotoFolder(
  accessToken: string,
  existingFolderId?: string
): Promise<{ id: string; name: string }> {
  if (existingFolderId) {
    try {
      const res = await driveFetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existingFolderId)}?fields=id,name,trashed`,
        accessToken
      );
      const data = await res.json();
      if (data?.id && !data?.trashed) {
        return { id: data.id, name: data.name || FOLDER_NAME };
      }
    } catch (err) {
      if (err instanceof GoogleApiError && err.status === 401) {
        throw err;
      }
      // Folder may have been deleted or inaccessible; fall back to search/create
    }
  }

  const query = `mimeType='application/vnd.google-apps.folder' and name='${FOLDER_NAME}' and trashed=false`;
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)&pageSize=5`,
    accessToken
  );
  const searchData = await searchRes.json();
  if (Array.isArray(searchData.files) && searchData.files.length > 0) {
    return {
      id: searchData.files[0].id,
      name: searchData.files[0].name || FOLDER_NAME,
    };
  }

  const createRes = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  const created = await createRes.json();
  return { id: created.id, name: created.name || FOLDER_NAME };
}

export interface UploadedPhotoResult {
  fileId: string;
  name: string;
  webViewLink: string;
}

export async function uploadBusinessPhoto(
  accessToken: string,
  folderId: string,
  blob: Blob,
  fileName: string
): Promise<UploadedPhotoResult> {
  const metadata = {
    name: fileName,
    parents: [folderId],
    mimeType: 'image/jpeg',
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', blob, fileName);

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    accessToken,
    {
      method: 'POST',
      body: form,
    }
  );

  const data = await res.json();
  return {
    fileId: data.id,
    name: data.name || fileName,
    webViewLink:
      data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
}

export async function fetchDriveImageBlobUrl(
  accessToken: string,
  fileId: string
): Promise<string> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function deleteDriveFile(
  accessToken: string,
  fileId: string
): Promise<void> {
  if (!fileId) return;
  await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}
