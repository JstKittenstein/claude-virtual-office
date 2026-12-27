"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {getSupabase} from "@/lib/supabase";
export default function LoginForm(){
 const router=useRouter();const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [busy,setBusy]=useState(false);const [error,setError]=useState<string|null>(null);
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError(null);const db=getSupabase();if(!db){setError("Supabase belum dikonfigurasi. Tambahkan URL dan publishable key.");setBusy(false);return;}
  const {error}=await db.auth.signInWithPassword({email:email.trim(),password});
  if(error){setError(error.message);setBusy(false);return;}router.replace("/");router.refresh();
 }
 return <form onSubmit={submit} className="panel w-full max-w-md space-y-4 p-6 sm:p-8"><div><label htmlFor="email" className="mb-1.5 block text-xs muted">Admin email</label><input id="email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm outline-none focus:border-[#a8d8b5]/60"/></div><div><label htmlFor="password" className="mb-1.5 block text-xs muted">Password</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm outline-none focus:border-[#a8d8b5]/60"/></div>{error&&<p role="alert" className="rounded-lg border border-rose-300/20 bg-rose-300/5 p-3 text-xs text-rose-200">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-[#a8d8b5] px-4 py-3 text-sm font-semibold text-[#18201a] disabled:opacity-60">{busy?"Signing in…":"Sign in"}</button><p className="text-[11px] leading-relaxed muted">Admin access only. Public sign-up is disabled; ask the project owner to provision an account.</p></form>;
}