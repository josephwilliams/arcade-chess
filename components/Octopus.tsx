"use client";

import { useEffect, useRef } from "react";
import { armPaths, drawOctopus, OCTOPUS_BLEED, OCTOPUS_HEIGHT, OCTOPUS_WIDTH, ROUTINE_COUNT, type Dance, type Point, type Pull } from "@/lib/octopus";

/** Left alone, how long before his arms swap waves. */
const DANCE_TICKS = 120;
/** How near an arm a finger has to land to grab it, and how far an arm can stretch, in his pixels. */
const GRAB_REACH = 7;
const STRETCH = 75;
/** A press that moves less than this is a click. */
const CLICK_REACH = 2;

const WIDTH = OCTOPUS_WIDTH + OCTOPUS_BLEED * 2;
const HEIGHT = OCTOPUS_HEIGHT + OCTOPUS_BLEED * 2;
const BLEED = {
  left: `${(-OCTOPUS_BLEED / OCTOPUS_WIDTH) * 100}%`,
  top: `${(-OCTOPUS_BLEED / OCTOPUS_HEIGHT) * 100}%`,
  width: `${(WIDTH / OCTOPUS_WIDTH) * 100}%`,
};

/** The mascot. Every arm makes its own wave. Click him for his next routine; grab an arm and it stretches. */
export function Octopus() {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = box.current!;
    const ctx = canvas.current!.getContext("2d")!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return drawOctopus(ctx, 0, armPaths(0, null, null), false);
    // Starts somewhere different every time.
    let tick = Math.floor(Math.random() * 10_000);
    let dance: Dance = { from: { routine: null, shuffle: tick }, to: { routine: null, shuffle: tick }, since: tick, poked: -Infinity };
    let arms: Point[][] = [];
    let pull: Pull | null = null;
    let grabbedAt: Point = [0, 0];
    let speed: Point = [0, 0];

    /** Left alone, the arms swap waves now and then. Never a whole lap, which would hand them all the same one again. */
    const swap = () => {
      const { to } = dance;
      dance = { ...dance, from: to, to: { ...to, shuffle: to.shuffle + 1 + Math.floor(Math.random() * 5) }, since: tick };
    };
    /** A click: on to the next routine, and after the last one, back to every arm for itself. */
    const poke = () => {
      const { routine, shuffle } = dance.to;
      const next = routine === null ? 0 : routine + 1;
      dance = { from: dance.to, to: { routine: next < ROUTINE_COUNT ? next : null, shuffle }, since: tick, poked: tick };
    };
    const draw = () => {
      arms = armPaths(tick, dance, pull);
      drawOctopus(ctx, tick, arms, pull?.held ?? false);
    };
    const step = () => {
      tick++;
      if (dance.to.routine === null && tick - dance.since >= DANCE_TICKS) swap();
      if (pull && !pull.held) {
        // Springs back past where it started, and wobbles to a stop.
        const { by } = pull;
        speed = [(speed[0] - by[0] * 0.5) * 0.78, (speed[1] - by[1] * 0.5) * 0.78];
        pull.by = [by[0] + speed[0], by[1] + speed[1]];
        if (Math.hypot(...pull.by) + Math.hypot(...speed) < 1) pull = null;
      }
      draw();
    };

    const toPixels = ({ clientX, clientY }: { clientX: number; clientY: number }): Point => {
      const { left, top, width } = element.getBoundingClientRect();
      const scale = OCTOPUS_WIDTH / width;
      return [(clientX - left) * scale, (clientY - top) * scale];
    };
    /** The arm under a spot, and how far along it. */
    const armAt = ([x, y]: Point) => {
      let nearest = { arm: -1, at: 0, distance: GRAB_REACH };
      arms.forEach((path, arm) =>
        path.forEach(([px, py], i) => {
          const distance = Math.hypot(px - x, py - y);
          const at = i / (path.length - 1);
          // The first bit is hidden behind his body.
          if (distance < nearest.distance && at > 0.15) nearest = { arm, at, distance };
        }),
      );
      return nearest.arm < 0 ? null : nearest;
    };

    const press = (event: PointerEvent) => {
      const spot = toPixels(event);
      const found = armAt(spot);
      grabbedAt = spot;
      if (!found) return poke();
      element.setPointerCapture(event.pointerId);
      pull = { arm: found.arm, at: found.at, by: [0, 0], held: true };
      draw();
    };
    const move = (event: PointerEvent) => {
      const spot = toPixels(event);
      if (!pull?.held) {
        element.style.cursor = armAt(spot) ? "grab" : "pointer";
        return;
      }
      element.style.cursor = "grabbing";
      const [dx, dy] = [spot[0] - grabbedAt[0], spot[1] - grabbedAt[1]];
      const distance = Math.hypot(dx, dy) || 1;
      // Follows the hand at first, then gets harder to pull.
      const give = (STRETCH * (1 - Math.exp(-distance / STRETCH))) / distance;
      pull.by = [dx * give, dy * give];
      draw();
    };
    const release = () => {
      if (!pull?.held) return;
      pull.held = false;
      speed = [0, 0];
      element.style.cursor = "";
      if (Math.hypot(...pull.by) < CLICK_REACH) poke();
      else dance = { ...dance, poked: tick };
    };
    // Dragging an arm mustn't scroll the page, but swiping past the rest of him should.
    const touch = (event: TouchEvent) => {
      if (armAt(toPixels(event.touches[0]))) event.preventDefault();
    };

    step();
    const timer = setInterval(step, 60);
    element.addEventListener("pointerdown", press);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", release);
    element.addEventListener("pointercancel", release);
    element.addEventListener("touchstart", touch, { passive: false });
    return () => {
      clearInterval(timer);
      element.removeEventListener("pointerdown", press);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", release);
      element.removeEventListener("pointercancel", release);
      element.removeEventListener("touchstart", touch);
    };
  }, []);
  return (
    <div ref={box} className="octopus" aria-hidden>
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} style={BLEED} />
    </div>
  );
}
