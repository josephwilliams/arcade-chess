import type { Metadata, Viewport } from "next";
import { Dela_Gothic_One, Jersey_10 } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import Link from "next/link";
import { Analytics } from "@/components/Analytics";
import { AccountBridge, CLERK_APPEARANCE, CLERK_LOCALIZATION, SignInLink } from "@/components/Account";
import { ProfileLink } from "@/components/ProfileLink";
import { TintFilters } from "@/components/TintFilters";
import { LOOKS_SCRIPT } from "@/lib/looks";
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
    // The looks script sets the board's colours on <html> before React gets there.
    <html lang="en" className={`${hud.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOOKS_SCRIPT }} />
      </head>
      <body>
        <TintFilters />
        <ClerkProvider appearance={CLERK_APPEARANCE} localization={CLERK_LOCALIZATION}>
          <AccountBridge />
          <Analytics />
          <header>
            <Link href="/" className="home-link">
              <img src="/icon.svg" alt="" width={32} height={32} />
              Arcade Chess
            </Link>
            <nav>
              <Link href="/story">Story</Link>
              <Link href="/leaderboard">Leaderboard</Link>
              <SignInLink />
              <ProfileLink />
            </nav>
          </header>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
