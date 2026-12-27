import type {Metadata} from "next";
import "./globals.css";
import {AuthProvider} from "@/lib/auth-provider";
export const metadata:Metadata={title:"Claude Virtual Office",description:"A private virtual office for your Claude accounts."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><AuthProvider>{children}</AuthProvider></body></html>;}