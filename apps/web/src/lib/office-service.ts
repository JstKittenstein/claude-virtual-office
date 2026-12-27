import type {ActivityLog,Employee,EmployeeStatusRecord} from "../../../../packages/contracts/src/index";
import type {ActivityItem,EmployeeDirectoryItem,OfficeDevice,OfficeEmployee,OfficeSnapshot,OfficeStatus} from "./domain";
import {getSupabase} from "./supabase";
import type {CreatePairingCodeResponse} from "./service-types";
const valid=new Set<OfficeStatus>(["working","idle","offline"]);
const statusOf=(v:unknown):OfficeStatus=>typeof v==="string"&&valid.has(v as OfficeStatus)?v as OfficeStatus:"offline";
function requireClient(){const db=getSupabase();if(!db)throw new Error("Supabase URL dan publishable key belum dikonfigurasi.");return db;}
export async function fetchOfficeSnapshot():Promise<OfficeSnapshot>{
 const db=requireClient();
 const [people,states,logs]=await Promise.all([
  db.from("employees").select("id,name,avatar,desk_number,is_active,created_at,updated_at").eq("is_active",true).order("desk_number"),
  db.from("employee_status").select("employee_id,status,last_seen,status_since,current_session_started_at,updated_at"),
  db.from("activity_logs").select("id,employee_id,status,started_at,ended_at,duration_seconds,created_at").order("started_at",{ascending:false}).limit(100)
 ]);
 if(people.error)throw people.error;if(states.error)throw states.error;if(logs.error)throw logs.error;
 const employeesRaw=(people.data??[]) as Employee[];
 const statusRaw=(states.data??[]) as EmployeeStatusRecord[];
 const logRaw=(logs.data??[]) as ActivityLog[];
 const byId=new Map(statusRaw.map(s=>[s.employee_id,s]));
 const employees:OfficeEmployee[]=employeesRaw.map(p=>{const s=byId.get(p.id);return {...p,status:statusOf(s?.status),last_seen:s?.last_seen??null,status_since:s?.status_since??null,current_session_started_at:s?.current_session_started_at??null};});
 const activity:ActivityItem[]=logRaw.map(x=>({...x,status:statusOf(x.status)}));
 return {employees,activity};
}
export async function fetchEmployeeDirectory():Promise<EmployeeDirectoryItem[]>{
 const {data,error}=await requireClient().from("employees").select("id,name,desk_number,is_active").order("desk_number");
 if(error)throw error;return (data??[]) as EmployeeDirectoryItem[];
}
export async function fetchDevices():Promise<OfficeDevice[]>{
 const {data,error}=await requireClient().from("extension_devices").select("id,employee_id,device_name,is_active,last_seen,created_at").order("created_at",{ascending:false});
 if(error)throw error;return (data??[]) as OfficeDevice[];
}
async function invokeError(error:unknown):Promise<Error>{
 const ctx=(error as {context?:unknown})?.context;
 if(ctx instanceof Response){try{const body=await ctx.clone().json() as {error?:string};if(body.error)return new Error(body.error);}catch{/* use SDK message */}}
 return new Error(error instanceof Error?error.message:"Supabase function request failed.");
}
export async function createPairingCode(employee_id:string):Promise<CreatePairingCodeResponse>{
 const {data,error}=await requireClient().functions.invoke("create-pairing-code",{body:{employee_id}});
 if(error)throw await invokeError(error);
 if(!data?.success||typeof data.code!=="string"||typeof data.expires_at!=="string")throw new Error("Invalid pairing-code response.");
 return data as CreatePairingCodeResponse;
}
export async function revokeDevice(device_id:string):Promise<void>{
 const {data,error}=await requireClient().functions.invoke("revoke-device",{body:{device_id}});
 if(error)throw await invokeError(error);
 if(!data?.success)throw new Error("Device revocation was not confirmed.");
}
export function subscribeToStatus(onChange:()=>void,onStatus:(s:string)=>void){
 const db=requireClient();
 const channel=db.channel("office-status").on("postgres_changes",{event:"*",schema:"public",table:"employee_status"},onChange).subscribe(onStatus);
 return ()=>{void db.removeChannel(channel);};
}