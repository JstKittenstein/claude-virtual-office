/** Baseline yang disalin dari docs/TECHNICAL_CONTRACT.md §6, §7, §9. Perubahan = change control (§19). */
export type EmployeeStatus = "working" | "idle" | "offline";

export interface Employee {
  id: string; name: string; avatar: string | null; desk_number: number;
  is_active: boolean; created_at: string; updated_at: string;
}
export interface EmployeeStatusRecord {
  employee_id: string; status: EmployeeStatus; last_seen: string | null;
  status_since: string | null; current_session_started_at: string | null; updated_at: string;
}
export interface ActivityLog {
  id: string; employee_id: string; status: EmployeeStatus; started_at: string;
  ended_at: string | null; duration_seconds: number | null; created_at: string;
}
export interface ExtensionDevice {
  id: string; employee_id: string; device_name: string | null;
  is_active: boolean; last_seen: string | null; created_at: string;
}
export interface HeartbeatRequest { device_id: string; status: "working" | "idle"; detected_at: string; }
export interface HeartbeatResponse { success: boolean; server_time: string; next_heartbeat_ms: number; }

export const HEARTBEAT_INTERVAL_MS = 15_000;
export const OFFLINE_TIMEOUT_MS = 60_000;
