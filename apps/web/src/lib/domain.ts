/** UI projection of the baseline contract; replace with packages/contracts imports when delivered. */
export type OfficeStatus = "working" | "idle" | "offline";
export type OfficeEmployee = { id:string; name:string; avatar:string|null; desk_number:number; is_active:boolean; status:OfficeStatus; last_seen:string|null; status_since:string|null; current_session_started_at:string|null };
export type ActivityItem = { id:string; employee_id:string; status:OfficeStatus; started_at:string; ended_at:string|null; duration_seconds:number|null };
export type OfficeSnapshot = { employees:OfficeEmployee[]; activity:ActivityItem[] };
export type DataMode = "demo"|"supabase";