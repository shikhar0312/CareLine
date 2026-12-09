import Link from "next/link";

export default function HomePage() {
  return (
    <main className="page">
      <h1>CareLine Assistant</h1>
      <p>A voice receptionist for hospital appointments.</p>
      <Link className="primary-action" href="/call">
        Call CareLine
      </Link>
    </main>
  );
}
