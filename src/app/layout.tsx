import type { Metadata, Viewport } from "next";
import { DM_Sans, Nunito } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm",
  subsets: ["latin"],
});

const nunito = Nunito({
  variable: "--font-nunito",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "YATHARTHA Foods ERP",
  description: "Plant, inventory, sales and GST billing for YATHARTHA Foods & Beverages",
  icons: { icon: "/media/logo.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Let the page reach under the iPhone notch; the top bar and menu pad themselves with safe-area insets.
  viewportFit: "cover",
};

/** Apply the saved light/dark choice before paint so pages do not flash. */
const THEME_INIT = `try{if(localStorage.getItem("yatharth-theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${dmSans.variable} ${nunito.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
