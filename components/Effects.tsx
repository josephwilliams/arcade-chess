"use client";

import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { BANNER_NODS, bannerFor, huntLine, nodLine, type Critter, type Nod, type Quiet } from "@/lib/phrases";
import { frame, WHOLE_BOARD } from "@/lib/framing";
import { playEffectSound, playSound } from "@/lib/sound";
import type { Color, Fx } from "@/shared/protocol";
import { PUZZLE } from "@/shared/tuning";
import { Arena, BLEED } from "./arena";
import { random } from "./pixel";

export interface EffectsHandle {
  /** `square` is where it happens, e.g. the last move's destination. */
  /** `blunders` counts the blunders the losing side has made in a row, this one included. */
  /** `banner` replaces the usual one, for a nod. */
  play(fx: Pick<Fx, "effect" | "side" | "intensity">, square: string, blunders?: number, banner?: string): void;
  move(from: string, to: string, color: Color, capture: boolean, checkedKing: string | null, chain: number): void;
  /** A small word over an ordinary move. */
  quiet(kind: Quiet, square: string, side: Color): void;
  /** A rook turns into a pig, or a knight into an octopus, for a moment. Returns how long to hide the pieces on `squares`. */
  critter(critter: Critter, squares: string[], side: Color): number;
  /** Calls out a rare find. */
  headline(text: string, side: Color): void;
  /** Names the opening, once it's settled. */
  opening(name: string): void;
  /** A nod to a famous chess moment, made by `side` on `square`. */
  nod(nod: Nod, square: string, side: Color): void;
  /** Clears marks left by earlier moves, and sets the running capture count. */
  reset(chain: number): void;
  /** Pulls the camera in on these squares, or back out with null. */
  zoom(squares: string[] | null): void;
  /** Cages the king that has a forced mate against it, or frees it with null. */
  doom(king: { square: string; by: Color } | null): void;
}

interface Props {
  orientation: Color;
  /** Nobody on this board is "you", so describe things from the outside. */
  watching?: boolean;
  advantage: Color | null;
  level: 0 | 1 | 2;
  /** Frames the board while the viewer looks for the move that punishes a blunder. */
  hunting?: boolean;
  /** Whether the combo counter fits beside the board. When it doesn't, it's left to the page. */
  onRoomy?: (roomy: boolean) => void;
  children: ReactNode;
  ref: Ref<EffectsHandle>;
}

const spread = { inset: `${-BLEED * 100}%`, width: `${(1 + BLEED * 2) * 100}%` };

/** Jumps between positions instead of easing, like a console moving the whole screen. */
function shake(element: HTMLElement, strength: number) {
  const reach = 3 + strength * 3;
  const count = 5 + strength * 2;
  const frames: Keyframe[] = Array.from({ length: count }, (_, i) => {
    const left = reach * (1 - i / count);
    return { transform: `translate(${Math.round(random(-left, left))}px, ${Math.round(random(-left, left))}px)`, easing: "steps(1)" };
  });
  element.animate([...frames, { transform: "none" }], { duration: 200 + strength * 80 });
}

export function Effects({ orientation, watching = false, advantage, level, hunting = false, onRoomy, children, ref }: Props) {
  const viewer = watching ? null : orientation;
  const stage = useRef<HTMLDivElement>(null);
  const camera = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const rim = useRef<HTMLCanvasElement>(null);
  const arena = useRef<Arena | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const created = new Arena(canvas.current!, rim.current!);
    arena.current = created;
    return () => created.destroy();
  }, []);

  useEffect(() => {
    const current = arena.current!;
    current.onRoomy = onRoomy ?? null;
    onRoomy?.(current.roomy());
  }, [onRoomy]);

  useEffect(() => {
    Object.assign(arena.current!, { bottom: orientation, viewer, advantage, level, hunting });
  }, [orientation, viewer, advantage, level, hunting]);

  useImperativeHandle(ref, () => ({
    play({ effect, side, intensity }, square, blunders = 1, nodded) {
      if (!effect || !side) return;
      // Only a queen sacrifice gets a banner, unless it's a nod.
      const banner = nodded ?? (effect === "crack" && intensity === PUZZLE && side === viewer ? huntLine()
        : effect === "sacrifice" && intensity < 5 ? null : bannerFor(effect, side, viewer));
      const strength = arena.current!.play(effect, side, intensity, square, banner, blunders);
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) shake(stage.current!, strength);
      // Their blunder is your chance, so it sounds like one.
      if (effect === "crack" && side === orientation) playSound("chance");
      else playEffectSound(effect, intensity);
      if (banner) setAnnouncement(banner);
    },
    move(from, to, color, capture, checkedKing, chain) {
      arena.current!.move(from, to, color, capture, checkedKing, chain);
      if (chain >= 2 && !matchMedia("(prefers-reduced-motion: reduce)").matches) shake(stage.current!, Math.min(5, chain - 1));
    },
    quiet: (kind, square, side) => arena.current!.quiet(kind, square, side),
    critter(critter, squares, side) {
      playSound(critter === "octopus" ? "bloop" : "oink");
      return arena.current!.critter(critter, squares, side);
    },
    headline: (text, side) => arena.current!.headline(text, side),
    opening(name) {
      arena.current!.opening(name);
      setAnnouncement(name);
    },
    nod(nod, square, side) {
      const text = nodLine(nod);
      if (BANNER_NODS.includes(nod)) {
        arena.current!.nod(text, side);
        playSound("badge");
        setAnnouncement(text);
        return;
      }
      const bang = nod === "c4";
      arena.current!.callOut(text, square, side, bang);
      if (bang) {
        playEffectSound("explosion", 1);
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) shake(stage.current!, 1);
      } else playSound("badge");
    },
    reset: (chain) => arena.current!.reset(chain),
    zoom(squares) {
      const view = squares ? frame(squares, orientation) : WHOLE_BOARD;
      stage.current!.toggleAttribute("data-zoomed", squares !== null);
      camera.current!.style.transform = squares ? `scale(${1 / view.size}) translate(${-view.x * 100}%, ${-view.y * 100}%)` : "";
      arena.current!.view = view;
    },
    doom(king) {
      arena.current!.doomed = king;
    },
  }));

  return (
    <div ref={stage} className="stage" data-view={orientation}>
      <div className={`aura ${advantage ?? ""} ${advantage === orientation ? "bottom" : "top"}`} data-level={level} />
      <div ref={camera} className="camera">
        {children}
        <canvas ref={rim} className="rim" style={spread} />
        <canvas ref={canvas} className="electricity" style={spread} />
      </div>
      <p className="sr-only" aria-live="assertive">{announcement}</p>
    </div>
  );
}
