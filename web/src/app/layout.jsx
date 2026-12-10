import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { LocaleProvider } from "@/i18n/LocaleProvider";
import { AuthProvider } from "@/components/domain/AuthProvider";
import { ThemeProvider } from "@/components/domain/ThemeProvider";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-display",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-sans",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-mono",
});

export const metadata = {
  title: "BusKhujo — Intercity Bus Ticket Booking for Bangladesh",
  description:
    "Search and book intercity bus tickets across Bangladesh in BDT (Asia/Dhaka).",
};

export default function RootLayout({ children }) {
  const defaultLocale = process.env.NEXT_PUBLIC_DEFAULT_LOCALE === "bn" ? "bn" : "en";

  return (
    <html
      lang={defaultLocale}
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script id="buskhujo-theme-init">
          {`(function(){try{var t=localStorage.getItem('buskhujo_theme');if(t==='dark'||(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');document.documentElement.style.colorScheme='dark';}}catch(e){}})();`}
        </script>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&display=swap"
        />
      </head>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <LocaleProvider initialLocale={defaultLocale}>
            <AuthProvider>{children}</AuthProvider>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
