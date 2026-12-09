import type { Metadata } from "next";
import Link from "next/link";
import CallControls from "./CallControls";

export const metadata: Metadata = { title: "Call CareLine" };

export default function CallPage() {
  return (
    <main className="page">
      <h1>Call CareLine</h1>
      <CallControls />
      <Link href="/">Back to home</Link>
    </main>
  );
}
