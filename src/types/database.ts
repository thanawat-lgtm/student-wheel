export interface Station {
  id: number;
  name: string;
  short_name: string;
  color_hex: string;
  light_hex: string;
  slice_alt_hex: string;
}

export interface Student {
  id: number;
  station_id: number;
  full_name: string;
  is_picked: boolean;
  picked_at: string | null;
}

export interface Announcement {
  id: number;
  station_id: number;
  station_name: string;
  color_hex: string;
  student_name: string;
  created_at: string;
}

export interface SpinBroadcastPayload {
  station_id: number;
  sample_names?: string[];
}
