import type { Metadata } from "next";
import { Blurb } from "@/components/Blurb";
import { ElectricTitle } from "@/components/ElectricTitle";
import { LobbyPanel } from "@/components/LobbyPanel";
import { Octopus } from "@/components/Octopus";
import { DESCRIPTION } from "@/lib/facts";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const structuredData = {
  "@context": "https://schema.org",
  "@type": ["VideoGame", "WebApplication"],
  name: SITE_NAME,
  url: SITE_URL,
  image: `${SITE_URL}/icon-512.png`,
  description: DESCRIPTION,
  genre: ["Chess", "Arcade"],
  gamePlatform: "Web browser",
  operatingSystem: "Any",
  applicationCategory: "GameApplication",
  playMode: ["MultiPlayer", "SinglePlayer"],
  numberOfPlayers: { "@type": "QuantitativeValue", minValue: 1, maxValue: 2 },
  inLanguage: "en",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
  license: "https://www.gnu.org/licenses/agpl-3.0.html",
};

export default function Home() {
  return (
    <main className="lobby">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <LobbyPanel
        hero={
          <div className="hero">
            <Octopus />
            <ElectricTitle />
          </div>
        }
      >
        <Blurb icon="Checks" color="#1f9bff" title="Live wire">Always know who’s winning.</Blurb>
        <Blurb icon="holy-hell" color="#ff9d00" title="Blunders">You’ll know when they happen.</Blurb>
        <Blurb icon="Checkmates" color="#ff3b30" title="Fatality">Checkmate, with explosions.</Blurb>
      </LobbyPanel>
    </main>
  );
}
