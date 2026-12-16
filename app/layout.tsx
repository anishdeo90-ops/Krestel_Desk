import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Kestrel Desk", description: "Customer support helpdesk" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
