import React from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { StatusVerifikasi } from '../types/kpm';

interface StatusIndicatorProps {
  status: StatusVerifikasi;
  compact?: boolean;
}

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  status,
  compact = false,
}) => {
  const config = (() => {
    switch (status) {
      case 'Layak Graduasi':
        return {
          icon: Award,
          textClass: 'text-[#0D6E52]',
          label: 'Layak Graduasi',
        };
      case 'Terverifikasi Lapangan':
        return {
          icon: CheckCircle2,
          textClass: 'text-emerald-700',
          label: 'Terverifikasi Lapangan',
        };
      case 'Perlu Perbaikan':
        return {
          icon: AlertTriangle,
          textClass: 'text-red-700',
          label: 'Perlu Perbaikan',
        };
      default:
        return {
          icon: Clock,
          textClass: 'text-amber-700',
          label: 'Menunggu Verifikasi',
        };
    }
  })();

  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap shrink-0 ${
        compact ? 'text-xs' : 'text-xs sm:text-sm'
      } ${config.textClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{config.label}</span>
    </span>
  );
};
