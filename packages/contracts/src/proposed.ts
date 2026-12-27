/**
 * USULAN, BELUM DISETUJUI. Butuh review Gemini (server) dan ChatGPT (dashboard).
 * Extension TIDAK memanggil endpoint apa pun dari file ini.
 */

/** POST /functions/v1/create-pairing-code  (dashboard, auth user) */
export interface CreatePairingCodeRequest { employee_id: string; }
export interface CreatePairingCodeResponse { code: string; expires_at: string; }

/** POST /functions/v1/pair-device  (extension, tanpa device token) */
export interface PairDeviceRequest { code: string; device_name: string | null; }
export interface PairDeviceResponse {
  device_id: string;
  device_token: string; // hanya dikembalikan sekali; server simpan hash
  employee: { id: string; name: string; desk_number: number };
}

/** Usulan: POST /functions/v1/presence, Authorization: Bearer DEVICE_TOKEN */
export interface PresenceRequest { device_id: string; event: "no_eligible_tab"; detected_at: string; }
export interface PresenceResponse { success: boolean; server_time: string; }

/** Usulan: POST /functions/v1/revoke-device (extension memutus dirinya sendiri, Bearer DEVICE_TOKEN) */
export interface RevokeDeviceRequest { device_id: string; }
export interface RevokeDeviceResponse { success: boolean; }

export interface ApiError {
  success: false;
  error: "invalid_code" | "code_expired" | "code_used" | "employee_already_paired"
       | "invalid_token" | "device_revoked" | "invalid_request" | "rate_limited";
}
