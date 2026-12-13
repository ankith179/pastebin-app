import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pastebin - share text with a link",
  description:
    "Store text and share it with a link. Optionally expire by time or number of views.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <a href="/" className="logo">
            Pastebin
          </a>
          <span className="tagline">Share text with a link</span>
        </header>
        <main className="container">{children}</main>
        <footer className="site-footer">
          Pastes are unlisted: only people with the link can view them.
        </footer>
      </body>
    </html>
  );
}
