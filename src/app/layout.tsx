import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { DICTIONARIES, LANG_COOKIE, isLang } from "@/lib/i18n";
import { Italianno, Jost, Playfair_Display, Mukta, Mukta_Vaani, Noto_Serif_Devanagari, Noto_Serif_Gujarati } from "next/font/google";
import "@/styles/base.css";

/* Brand typography verified on mkjewels.in: Jost (body) + Playfair (headings). */
const jost = Jost({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-jost", display: "swap" });
/* Script accent used by the original page for "Experience" / "You". */
const italianno = Italianno({ subsets: ["latin"], weight: "400", variable: "--font-italianno", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], weight: ["500", "600"], style: ["normal", "italic"], variable: "--font-playfair", display: "swap" });

/* Script fallbacks: downloaded only when Devanagari / Gujarati glyphs are on screen (unicode-range). */
const mukta = Mukta({ subsets: ["devanagari"], weight: ["300", "400", "500"], variable: "--font-mukta", display: "swap", preload: false });
const muktaVaani = Mukta_Vaani({ subsets: ["gujarati"], weight: ["300", "400", "500"], variable: "--font-mukta-vaani", display: "swap", preload: false });
const serifDeva = Noto_Serif_Devanagari({ subsets: ["devanagari"], weight: ["500", "600"], variable: "--font-noto-serif-deva", display: "swap", preload: false });
const serifGuj = Noto_Serif_Gujarati({ subsets: ["gujarati"], weight: ["500", "600"], variable: "--font-noto-serif-guj", display: "swap", preload: false });

export const metadata: Metadata = {
  title: "MK Jewels — Customer Experience",
  description: "Share your experience with MK Jewels.",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const pref = (await cookies()).get(LANG_COOKIE)?.value;
  const htmlLang = isLang(pref) ? DICTIONARIES[pref].meta.htmlLang : "en";
  const fontVars = [jost, playfair, italianno, mukta, muktaVaani, serifDeva, serifGuj].map((f) => f.variable).join(" ");
  return (
    <html lang={htmlLang} className={fontVars}>
      <body>{children}</body>
    </html>
  );
}
