import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Michroma } from "next/font/google";
import { PageViews } from "@/components/PageViews";
import "./globals.css";

const mono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["300", "400", "600"],
});

const display = Michroma({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "NightDesk",
  description: "Stock research terminal",
};

export const viewport: Viewport = {
  themeColor: "#040405",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${mono.variable} ${display.variable}`}>
      <body>
        {children}
        <PageViews />
      </body>
    </html>
  );
}
