import type { Metadata } from "next";
import Link from "next/link";
import { Octopus } from "@/components/Octopus";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="notice">
      <Octopus />
      <h1>Page not found</h1>
      <p>There’s nothing at this address.</p>
      <Link className="button primary" href="/">Start a game</Link>
    </main>
  );
}
