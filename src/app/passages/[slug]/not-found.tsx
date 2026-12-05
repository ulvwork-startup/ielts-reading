import Link from "next/link";

export default function PassageNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Passage not found</h1>
      <p className="mt-2 text-muted">It may have been removed or the link is wrong.</p>
      <Link href="/passages" className="mt-6 inline-block text-accent hover:underline">
        Back to all passages
      </Link>
    </div>
  );
}
