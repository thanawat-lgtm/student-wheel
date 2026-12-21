import type { Station } from '../types/database';

export const DEFAULT_STATIONS: Station[] = [
  {
    id: 1,
    name: 'อนุบาล 1 - 3',
    short_name: 'อ.1-3',
    color_hex: '#E11D48',
    light_hex: '#FFF1F2',
    slice_alt_hex: '#FB7185',
  },
  {
    id: 2,
    name: 'ประถมศึกษาปีที่ 1',
    short_name: 'ป.1',
    color_hex: '#EA580C',
    light_hex: '#FFF7ED',
    slice_alt_hex: '#FB923C',
  },
  {
    id: 3,
    name: 'ประถมศึกษาปีที่ 2',
    short_name: 'ป.2',
    color_hex: '#D97706',
    light_hex: '#FFFBEB',
    slice_alt_hex: '#FBBF24',
  },
  {
    id: 4,
    name: 'ประถมศึกษาปีที่ 3',
    short_name: 'ป.3',
    color_hex: '#059669',
    light_hex: '#ECFDF5',
    slice_alt_hex: '#34D399',
  },
  {
    id: 5,
    name: 'ประถมศึกษาปีที่ 4',
    short_name: 'ป.4',
    color_hex: '#0284C7',
    light_hex: '#F0F9FF',
    slice_alt_hex: '#38BDF8',
  },
  {
    id: 6,
    name: 'ประถมศึกษาปีที่ 5',
    short_name: 'ป.5',
    color_hex: '#4F46E5',
    light_hex: '#EEF2FF',
    slice_alt_hex: '#818CF8',
  },
  {
    id: 7,
    name: 'ประถมศึกษาปีที่ 6',
    short_name: 'ป.6',
    color_hex: '#7C3AED',
    light_hex: '#F5F3FF',
    slice_alt_hex: '#A78BFA',
  },
];

export const REALTIME_BROADCAST_CHANNEL = 'wheel-live-events';
export const WINNER_MODAL_DURATION_MS = 20000;
export const WHEEL_SPIN_DURATION_MS = 3800;
