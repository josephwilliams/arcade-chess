import { TINTS } from "@/shared/looks";

const channel = (hex: string, i: number) => (parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255).toFixed(3);

/**
 * Piece colours. Each filter turns a piece grey, then maps dark to light onto three colours: outline, body, shine.
 * It works the same on pixel and crisp pieces. The stylesheet picks one by id.
 */
export function TintFilters() {
  return (
    <svg width="0" height="0" aria-hidden style={{ position: "absolute" }}>
      {TINTS.flatMap((tint) =>
        "white" in tint
          ? (["white", "black"] as const).map((side) => (
              <filter key={`${tint.id}-${side}`} id={`tint-${tint.id}-${side}`} colorInterpolationFilters="sRGB">
                <feColorMatrix type="matrix" values="0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0" />
                <feComponentTransfer>
                  {(["feFuncR", "feFuncG", "feFuncB"] as const).map((Func, i) => (
                    <Func key={Func} type="table" tableValues={tint[side].map((hex) => channel(hex, i)).join(" ")} />
                  ))}
                </feComponentTransfer>
              </filter>
            ))
          : [],
      )}
    </svg>
  );
}
