import type {Metadata} from "next";
import "./globals.css";
export const metadata:Metadata={title:"Claude Virtual Office",description:"A tiny virtual office for your Claude accounts."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}