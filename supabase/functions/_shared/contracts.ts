/** API contract v1. Source for packages/contracts. Timestamps are ISO 8601 UTC. */
export type EmployeeStatus = "working" | "idle" | "offline";

export interface CreatePairingCodeRequest { employee_id: string }
export interface CreatePairingCodeResponse {
  success: true;
  code: string; // "XXXX-XXXX", shown once
  expires_at: string;
}

export interface PairDeviceRequest { code: string; device_name?: string }
export interface PairDeviceResponse {
  success: true;
  device_id: string;
  device_token: string; // returned once
  employee: { id: string; name: string; desk_number: number };
  heartbeat_interval_ms: number;
}

export interface HeartbeatRequest {
  device_id: string;
  status: "working" | "idle";
  detected_at: string;
}
export interface HeartbeatResponse {
  success: true;
  server_time: string;
  next_heartbeat_ms: number;
}

export interface PresenceRequest {
  device_id: string;
  event: "no_eligible_tab";
  detected_at: string;
}
export interface PresenceResponse { success: true; server_time: string }

export interface RevokeDeviceRequest { device_id: string }
export interface RevokeDeviceResponse { success: true }

export type ErrorCode =
  | "INVALID_REQUEST" | "INVALID_OR_EXPIRED_CODE" | "UNAUTHORIZED" | "DEVICE_REVOKED"
  | "FORBIDDEN" | "EMPLOYEE_NOT_FOUND" | "DEVICE_NOT_FOUND" | "METHOD_NOT_ALLOWED"
  | "CLOCK_SKEW" | "INTERNAL_ERROR";
export interface ErrorResponse { success: false; error: ErrorCode }
