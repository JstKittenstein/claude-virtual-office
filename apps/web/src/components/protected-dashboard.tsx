"use client";
import {useEffect} from "react";
import {useRouter} from "next/navigation";
import {useAuth} from "@/lib/auth-provider";
import OfficeDashboard from "./office-dashboard";
export default function ProtectedDashboard(){
 const {state,message,signOut}=useAuth();const router=useRouter();
 useEffect(()=>{if(state==="signed-out"||state==="unconfigured")router.replace("/login");},[state,router]);
 if(state==="loading")return <main className="grid min-h-screen place-items-center text-sm muted">Checking admin session…</main>;
 if(state==="forbidden")return <main className="grid min-h-screen place-items-center px-5"><div className="panel max-w-md p-6"><h1 className="text-lg font-semibold">Admin access required</h1><p className="mt-2 text-sm muted">{message??"This account cannot access the office."}</p><button onClick={async()=>{await signOut();router.replace("/login");}} className="mt-5 rounded-xl bg-white/10 px-4 py-2 text-sm">Sign out</button></div></main>;
 if(state!=="admin")return <main className="grid min-h-screen place-items-center text-sm muted">Redirecting to login…</main>;
 return <OfficeDashboard onSignOut={async()=>{await signOut();router.replace("/login");}}/>;
}