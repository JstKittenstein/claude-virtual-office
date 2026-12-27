import type { ActivityLog, Employee, EmployeeStatus, EmployeeStatusRecord, ExtensionDevice } from "../../../../packages/contracts/src/index";
export type OfficeStatus = EmployeeStatus;
export type OfficeEmployee = Employee & Pick<EmployeeStatusRecord,"status"|"last_seen"|"status_since"|"current_session_started_at">;
export type ActivityItem = ActivityLog;
export type OfficeDevice = Pick<ExtensionDevice,"id"|"employee_id"|"device_name"|"is_active"|"last_seen"|"created_at">;
export type EmployeeDirectoryItem = Pick<Employee,"id"|"name"|"desk_number"|"is_active">;
export type OfficeSnapshot = { employees:OfficeEmployee[]; activity:ActivityItem[] };
export type DataMode = "demo"|"supabase";