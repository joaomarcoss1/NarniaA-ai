import type { Metadata } from "next";
import "./globals.css";
export const metadata:Metadata={title:{default:"Nárnia Açaí Gestão",template:"%s | Nárnia Açaí Gestão"},description:"Gestão interna da Nárnia Açaí",applicationName:"Nárnia Açaí Gestão"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="pt-BR"><body>{children}</body></html>}