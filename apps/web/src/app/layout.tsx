import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "@/styles/app.css";
import { ThemeProvider } from "@/providers/theme-provider";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

// All pages are client-side; skip static prerendering (framer-motion accesses document at init)
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Diffit - Smart Text Comparison Tool",
  description:
    "Compare text, files, and documents with advanced diff visualization.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.variable}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
