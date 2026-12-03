import "./globals.css";

export const metadata = {
  title: "BusKhujo — Intercity Bus Ticket Booking for Bangladesh",
  description: "Search and book intercity bus tickets across Bangladesh in BDT.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
