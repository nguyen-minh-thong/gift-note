import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/providers/AppContext";
import { PwaRegistrar, ToastViewport } from "@/components/ui/ToastViewport";

const fontSans = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
  display: "swap",
});

const fontDisplay = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  variable: "--font-display",
  weight: ["600", "700", "800"],
  display: "swap",
});

const fontMono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  variable: "--font-mono",
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "GiftNote - Personal Multimedia Notes on GitHub",
  description:
    "Sổ tay ghi chú cá nhân kèm ảnh WebP và video ngắn, lưu nháp tức thì 0ms và đồng bộ riêng tư lên tài khoản GitHub của bạn.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "GiftNote",
  },
  openGraph: {
    title: "GiftNote - GitHub-Backed Multimedia Notes",
    description:
      "Ghi chú chữ, ảnh WebP & video ngắn lưu trọn trên Private GitHub Repository của bạn.",
    type: "website",
  },
  icons: {
    icon: "/icons/icon-192.svg",
    apple: "/icons/icon-192.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8f4" },
    { media: "(prefers-color-scheme: dark)", color: "#12151c" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${fontSans.variable} ${fontDisplay.variable} ${fontMono.variable}`}
    >
      <body className="font-sans antialiased">
        <AppProvider>
          <PwaRegistrar />
          {children}
          <ToastViewport />
        </AppProvider>
      </body>
    </html>
  );
}
