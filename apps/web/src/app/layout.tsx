import type { Metadata } from 'next';
import './globals.css';
export const metadata:Metadata={title:'ClientSphere | CRM & Sales Workspace',description:'ClientSphere enterprise CRM and sales pipeline workspace'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>;}
