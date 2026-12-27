import type { Metadata, Viewport } from "next";
import { Dela_Gothic_One, Jersey_10 } from "next/font/google";
import Link from "next/link";
import { ProfileLink } from "@/components/ProfileLink";
import { DESCRIPTION } from "@/lib/facts";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import "@lichess-org/chessground/assets/chessground.base.css";
import "@lichess-org/chessground/assets/chessground.brown.css";
import "./board.css";
import "./globals.css";
import "./analysis.css";

const hud = Jersey_10({ variable: "--font-hud", weight: "400", subsets: ["latin"] });
const display = Dela_Gothic_One({ variable: "--font-dela", weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME}: fast online chess that hits back`, template: `%s | ${SITE_NAME}` },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#06071a", colorScheme: "dark" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${hud.variable} ${display.variable}`}>
      <body>
        <header>
          <Link href="/">Arcade Chess</Link>
          <nav>
            <Link href="/story">Story</Link>
            <Link href="/leaderboard">Leaderboard</Link>
            <ProfileLink />
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
