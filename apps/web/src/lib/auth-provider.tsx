"use client";
import {createContext,useContext,useEffect,useMemo,useState} from "react";
import type {Session} from "@supabase/supabase-js";
import {getSupabase} from "./supabase";
type AuthState="loading"|"signed-out"|"admin"|"forbidden"|"unconfigured";
type AuthContextValue={state:AuthState;session:Session|null;message:string|null;signOut:()=>Promise<void>};
const AuthContext=createContext<AuthContextValue|null>(null);
export function AuthProvider({children}:{children:React.ReactNode}){
 const [state,setState]=useState<AuthState>("loading");const [session,setSession]=useState<Session|null>(null);const [message,setMessage]=useState<string|null>(null);
 useEffect(()=>{const db=getSupabase();if(!db){setState("unconfigured");return;}
  let alive=true;
  const check=async(s:Session|null)=>{if(!alive)return;setSession(s);if(!s){setState("signed-out");setMessage(null);return;}setState("loading");
   // RLS on employees is the backend's admin gate. Seeded employees make this a safe canary read;
   // non-admin authenticated users receive zero visible rows.
   const {data,error}=await db.from("employees").select("id").limit(1);
   if(!alive)return;
   if(error){setState("forbidden");setMessage(error.message);return;}
   if(!data?.length){setState("forbidden");setMessage("Akun ini belum terdaftar sebagai admin.");return;}
   setState("admin");setMessage(null);
  };
  void db.auth.getSession().then(({data,error})=>{if(error){setState("signed-out");setMessage(error.message);}else void check(data.session);});
  const {data:{subscription}}=db.auth.onAuthStateChange((_event,s)=>{setSession(s);setState(s?"loading":"signed-out");setTimeout(()=>void check(s),0);});
  return()=>{alive=false;subscription.unsubscribe();};
 },[]);
 const value=useMemo<AuthContextValue>(()=>({state,session,message,signOut:async()=>{const db=getSupabase();if(!db)return;const {error}=await db.auth.signOut();if(error)throw error;setSession(null);setState("signed-out");}}),[state,session,message]);
 return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth(){const value=useContext(AuthContext);if(!value)throw new Error("useAuth must be used inside AuthProvider");return value;}