import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Nárnia Açaí Gestão",
    template: "%s | Nárnia Açaí Gestão",
  },
  description: "Gestão interna da Nárnia Açaí",
  applicationName: "Nárnia Açaí Gestão",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Nárnia Gestão",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#2c1533",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
