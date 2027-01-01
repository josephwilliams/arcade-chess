/** Google Analytics for arcadechess.org. */
export const GA_ID = "G-B77BK9Z4EY";

/** The EU, the rest of the EEA, the UK and Switzerland: analytics waits for a yes there. */
const ASK = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH".split(" "),
);

/** Unknown countries are asked too: better a banner too many than tracking without a yes. */
export const needsConsent = (country: string | null) => !country || ASK.has(country);
