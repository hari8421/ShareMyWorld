import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";

export const metadata: Metadata = {
  title: "FamConnect - Family Communication Hub",
  description: "A private communication platform for your family",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen animated-bg">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
