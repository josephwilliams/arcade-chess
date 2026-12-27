"use client";

import { useEffect, useRef } from "react";

const SIZE = 22;

/** An emoji as chunky, hard-edged pixels, for when it's drawn big. */
export function PixelEmoji({ children }: { children: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current!.getContext("2d", { willReadFrequently: true })!;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.font = `${SIZE - 4}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(children, SIZE / 2, SIZE / 2 + 1);
    const image = ctx.getImageData(0, 0, SIZE, SIZE);
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = image.data[i] > 110 ? 255 : 0;
    ctx.putImageData(image, 0, 0);
  }, [children]);
  return <canvas ref={canvas} className="pixel-emoji" width={SIZE} height={SIZE} role="img" aria-label={children} />;
}
