/**
 * Sign-in / sign-up frame. On wide screens a reading card beside the form shows the app's core idea:
 * every answer comes with the sentence that proves it (the evidence is marked as if with a highlighter).
 */
export function AuthShell({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-10 sm:px-6 sm:py-16 lg:grid-cols-2 lg:gap-20">
      <div className="mx-auto w-full max-w-sm lg:mx-0 lg:justify-self-end">
        <h1 className="rise text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{title}</h1>
        <p className="rise mt-3 text-muted" style={{ ["--i" as string]: 1 }}>
          {text}
        </p>
        <div className="rise mt-8 rounded-2xl border border-line bg-surface p-5 sm:p-6" style={{ ["--i" as string]: 2 }}>
          {children}
        </div>
      </div>
      <EvidenceCard />
    </div>
  );
}

function EvidenceCard() {
  return (
    <figure aria-hidden className="relative hidden max-w-md lg:block">
      <div className="rise rounded-2xl border border-line bg-paper p-8" style={{ ["--i" as string]: 3 }}>
        <p className="text-sm text-muted">Paragraph B</p>
        <p className="mt-3 font-reading text-xl leading-relaxed text-ink">
          The decline seemed final when the national operator ended its sleeper services. Yet that same year,{" "}
          <mark className="evidence-mark" style={{ animationDelay: "900ms" }}>
            a neighbouring railway bought part of the old fleet
          </mark>{" "}
          and kept several routes running under a new name.
        </p>
      </div>
      <div
        className="rise -mt-6 ml-10 mr-4 rounded-2xl border border-line bg-surface p-5 shadow-lg"
        style={{ ["--i" as string]: 6 }}
      >
        <div className="flex items-start gap-3">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-danger text-xs font-semibold text-surface">4</span>
          <div className="min-w-0">
            <p className="text-ink">The railway bought the whole fleet.</p>
            <p className="mt-2 text-sm text-muted">
              You answered <span className="font-medium text-ink">TRUE</span>. Correct:{" "}
              <span className="font-medium text-success">FALSE</span>. The text says only <em>part</em> of it.
            </p>
          </div>
        </div>
      </div>
      <figcaption className="rise mt-6 pl-10 text-sm text-muted" style={{ ["--i" as string]: 8 }}>
        Every answer comes with the sentence that proves it.
      </figcaption>
    </figure>
  );
}
