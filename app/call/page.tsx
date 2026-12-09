import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Call CareLine" };

export default function CallPage() {
  return (
    <main className="page">
      <h1>Call CareLine</h1>
      <p>Live calling is not connected yet.</p>
      <Link href="/">Back to home</Link>
    </main>
  );
}
