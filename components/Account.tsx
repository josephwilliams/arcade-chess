"use client";

import { SignIn, useAuth } from "@clerk/nextjs";
import { cloneElement, useEffect, useState, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { accountChanged, currentAccount, onAccountChange } from "@/lib/socket";
import { rankOf } from "@/shared/ranks";
import { START_RATING } from "@/shared/tuning";
import { USERNAME } from "@/shared/usernames";
import { PixelBot } from "./PixelBot";
import { RankEmblem } from "./RankEmblem";

/** What an account is for, said wherever someone is asked to make one. */
export const NO_SPAM = "Your account just keeps your rating, goo and story progress. No email spam.";

/** Clerk's sign-in and sign-up screens, in the site's own colours and pixel font. */
export const CLERK_APPEARANCE = {
  // Ordered before the site's own layers in globals.css, so Tailwind's resets don't undo Clerk's styles.
  cssLayerName: "clerk",
  variables: {
    colorPrimary: "#ffd400",
    colorPrimaryForeground: "#1a1400",
    colorDanger: "#ff5c72",
    colorSuccess: "#6dff8f",
    colorBackground: "#12143a",
    colorForeground: "#ffffff",
    colorMutedForeground: "#b9c0f0",
    colorMuted: "#262a6b",
    colorNeutral: "#ffffff",
    colorInput: "#06071a",
    colorInputForeground: "#ffffff",
    colorBorder: "#262a6b",
    colorRing: "#ffd400",
    colorShadow: "transparent",
    colorModalBackdrop: "rgb(6 7 26 / 0.85)",
    fontFamily: "var(--font-hud), sans-serif",
    fontFamilyButtons: "var(--font-hud), sans-serif",
    // The pixel font is small for its size.
    fontSize: "1.25rem",
    borderRadius: "0",
  },
  elements: {
    cardBox: { boxShadow: "0 0 0 4px #ffd400" },
    // The site's own pixel font, big: the heavy display face is kept for the game's title.
    headerTitle: { fontFamily: "var(--font-hud), sans-serif", fontSize: "2.25rem", lineHeight: "1", fontWeight: "400", letterSpacing: "0.01em" },
    // The ring goes inside the field, so no edge of the card can cut it off.
    formFieldInput: { "&:focus, &:focus-visible": { outline: "none", boxShadow: "inset 0 0 0 2px #ffd400" } },
    otpCodeFieldInput: { "&:focus, &:focus-visible": { outline: "none", boxShadow: "inset 0 0 0 2px #ffd400" } },
  },
};

export const CLERK_LOCALIZATION = {
  signIn: { start: { title: "Sign in to Arcade Chess", titleCombined: "Sign in to Arcade Chess", subtitle: NO_SPAM, subtitleCombined: NO_SPAM } },
  signUp: { start: { title: "Join Arcade Chess", titleCombined: "Join Arcade Chess", subtitle: NO_SPAM, subtitleCombined: NO_SPAM } },
};

/** Clerk's form inside the site's own dialog, which draws the frame: so the card itself is bare. */
const BARE_CARD = {
  variables: { borderRadius: "0.75rem" },
  elements: {
    // The goo in the panel beside it says whose site this is.
    logoBox: { display: "none" },
    socialButtonsBlockButton: { background: "#262a6b", border: "none" },
    rootBox: { width: "100%" },
    cardBox: { width: "100%", maxWidth: "none", boxShadow: "none", border: "none", background: "transparent", overflow: "visible" },
    card: { background: "transparent", boxShadow: "none", border: "none", padding: "0", overflow: "visible" },
    footer: { background: "transparent" },
  },
};

/**
 * Opens the sign-in dialog from the one button it wraps. With `resume`, it also opens by itself when the page comes
 * back mid-sign-in, as it does from Google, so Clerk can finish (and turn a new Google account into a sign-up).
 */
export function SignInButton({ children, resume = false }: { children: ReactElement<{ onClick?: () => void }>; resume?: boolean }) {
  // Only ever rendered in the browser, once Clerk has loaded, so the address is there to read.
  const [open, setOpen] = useState(() => resume && location.hash.startsWith("#/"));
  return (
    <>
      {cloneElement(children, { onClick: () => setOpen(true) })}
      {open && <SignInDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * Sign in or sign up, scoreboard style: a blue panel with the goo you'd be and the rank you'd start at, and the form
 * beside it. On a phone the panel is a strip across the top.
 */
function SignInDialog({ onClose }: { onClose: () => void }) {
  const { isSignedIn } = useAuth();
  // Back to where they were, once they're in.
  const [here] = useState(() => location.pathname + location.search);
  const start = rankOf(START_RATING);

  useEffect(() => {
    if (isSignedIn) onClose();
  }, [isSignedIn, onClose]);

  useEffect(() => {
    const onKey = ({ key }: KeyboardEvent) => key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("keydown", onKey);
      // Clerk keeps its steps in the hash; leave the address as it was.
      if (location.hash.startsWith("#/")) history.replaceState(history.state, "", here);
    };
  }, [onClose, here]);

  return createPortal(
    <div className="sign-in-dialog" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div role="dialog" aria-modal aria-label="Sign in or sign up">
        <aside>
          <PixelBot bot={7} goo="goo" mood="dance" />
          <div className="start">
            <RankEmblem rank={start} size={40} />
            <strong>{start.name}</strong>
            <small>Where your rank starts</small>
          </div>
          <ul>
            <li>Climb 28 ranks against people</li>
            <li>Unlock goos, hats and weapons</li>
            <li>Keep your story progress</li>
          </ul>
        </aside>
        <div className="form">
          <button className="close" aria-label="Close" onClick={onClose}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="2" shapeRendering="crispEdges" />
            </svg>
          </button>
          <SignIn routing="hash" withSignUp forceRedirectUrl={here} signUpForceRedirectUrl={here} appearance={BARE_CARD} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Who's signed in, as the game server knows it. Null while it's being checked. */
export const useAccount = () => useSyncExternalStore(onAccountChange, currentAccount, () => null);

/** Tells the game server whenever someone signs in or out. */
export function AccountBridge() {
  const { isLoaded, userId } = useAuth();
  useEffect(() => {
    if (isLoaded) void accountChanged(userId ?? null);
  }, [isLoaded, userId]);
  return null;
}

/** In the header: a way in for guests. Members have their goo there instead. */
export function SignInLink() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded || isSignedIn) return null;
  return (
    <SignInButton resume>
      <button className="sign-in">Sign in</button>
    </SignInButton>
  );
}

/** What a guest sees in place of something only members get. */
export function SignInWall({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="sign-in-wall">
      <h2>{title}</h2>
      <p>{children}</p>
      <p className="no-spam">{NO_SPAM}</p>
      <SignInButton>
        <button className="button primary">Sign in or sign up</button>
      </SignInButton>
    </section>
  );
}

/** Picks a username, or changes it the one time that's allowed. */
export function UsernameForm({ current, onDone }: { current: string | null; onDone?: () => void }) {
  const [name, setName] = useState(current ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const response = await fetch("/api/username", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: name }) }).catch(() => null);
    const { error } = response ? ((await response.json()) as { error: string | null }) : { error: "Couldn't reach the server. Try again." };
    setSaving(false);
    setError(error);
    if (error) return;
    await accountChanged();
    onDone?.();
  }

  return (
    <form className="username" onSubmit={save}>
      <label>
        <span>{current ? "New username. You can only change it once." : "Pick a username"}</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          minLength={USERNAME.min}
          maxLength={USERNAME.max}
          pattern="[A-Za-z0-9_\-]+"
          autoComplete="username"
          required
          aria-invalid={Boolean(error)}
          aria-describedby="username-error"
        />
      </label>
      <button className="button primary" disabled={saving || name === current}>{saving ? "Saving…" : "Save"}</button>
      <p id="username-error" role="alert">{error}</p>
    </form>
  );
}
