export type RunStatus = "ready" | "active" | "stopped";

export type Run = {
  id: string;
  share_code: string;
  status: RunStatus;
  started_at: string | null;
  stopped_at: string | null;
  created_at: string;
};

export type RoutePoint = {
  id: number;
  run_id: string;
  latitude: number;
  longitude: number;
  recorded_at: string;
  speed_mps: number | null;
  accuracy_meters: number | null;
  heading_degrees: number | null;
  created_at: string;
};

export type Cheer = {
  id: number;
  run_id: string;
  message: string;
  sender_name: string | null;
  created_at: string;
};

export type Supporter = {
  id: string;
  run_id: string;
  display_name: string;
  last_seen: string;
  created_at: string;
};
