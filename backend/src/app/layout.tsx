import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Powers Assets Prospect Desk API",
  description: "Private API backend for Powers Assets Prospect Desk.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
