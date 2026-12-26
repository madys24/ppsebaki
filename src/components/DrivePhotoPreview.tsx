import React, { useEffect, useState } from 'react';
import { ExternalLink, ImageOff, Loader2 } from 'lucide-react';
import { fetchDriveImageBlobUrl } from '../lib/googleDrive';

interface DrivePhotoPreviewProps {
  driveFileId: string;
  linkFotoDrive: string;
  fallbackPhotoDataUrl?: string;
  accessToken: string | null;
  alt: string;
  className?: string;
}

const blobUrlCache = new Map<string, string>();

export const DrivePhotoPreview: React.FC<DrivePhotoPreviewProps> = ({
  driveFileId,
  linkFotoDrive,
  fallbackPhotoDataUrl,
  accessToken,
  alt,
  className = 'w-full h-48',
}) => {
  const [src, setSrc] = useState<string | null>(
    driveFileId ? blobUrlCache.get(driveFileId) || null : null
  );
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const safeInlineFallback =
    fallbackPhotoDataUrl &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(
      fallbackPhotoDataUrl
    )
      ? fallbackPhotoDataUrl
      : null;

  useEffect(() => {
    let active = true;
    if (!driveFileId || !accessToken) {
      return;
    }

    const cached = blobUrlCache.get(driveFileId);
    if (cached) {
      setSrc(cached);
      setFailed(false);
      return;
    }

    setLoading(true);
    setFailed(false);

    fetchDriveImageBlobUrl(accessToken, driveFileId)
      .then((objectUrl) => {
        if (!active) return;
        blobUrlCache.set(driveFileId, objectUrl);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [driveFileId, accessToken]);

  if (!driveFileId && !linkFotoDrive) {
    if (safeInlineFallback) {
      return (
        <div className={`relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${className}`}>
          <img
            src={safeInlineFallback}
            alt={alt}
            className="w-full h-full object-cover"
          />
          <span className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] font-medium backdrop-blur-xs">
            Pratinjau Cloud
          </span>
        </div>
      );
    }
    return (
      <div
        className={`${className} rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center gap-1.5 text-slate-400 p-4`}
      >
        <ImageOff className="w-6 h-6" />
        <span className="text-xs font-medium text-slate-500">
          Foto usaha belum dilampirkan
        </span>
      </div>
    );
  }

  if (loading) {
    return (
      <div
        className={`${className} rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center gap-2 text-slate-500`}
      >
        <Loader2 className="w-5 h-5 animate-spin text-[#0D6E52]" />
        <span className="text-xs">Memuat foto dari Drive...</span>
      </div>
    );
  }

  const safeDriveHref =
    linkFotoDrive && linkFotoDrive.startsWith('https://')
      ? linkFotoDrive
      : null;

  if (src && !failed) {
    return (
      <div className={`relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${className}`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setFailed(true)}
        />
        {safeDriveHref && (
          <a
            href={safeDriveHref}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-medium backdrop-blur-xs transition-colors min-h-[36px]"
          >
            <span>Buka Drive</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    );
  }

  return (
    <div
      className={`${className} rounded-xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center gap-2 p-4 text-center`}
    >
      <ImageOff className="w-6 h-6 text-slate-400" />
      <p className="text-xs text-slate-600">
        Pratinjau tidak dapat dimuat langsung
      </p>
      {safeDriveHref && (
        <a
          href={safeDriveHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50 min-h-[40px]"
        >
          <span>Lihat Foto di Google Drive</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      )}
    </div>
  );
};
