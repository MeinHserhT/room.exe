export default function HomePage() {
  return (
    <main className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="flex h-14 items-center justify-between border-b border-border-subtle bg-panel px-4">
        <span className="text-[1.0625rem] font-bold tracking-[-0.025em] text-ink">
          room.exe
        </span>
        <span className="font-mono text-[0.8125rem] tabular-nums text-muted">
          cm
        </span>
      </header>
      <section className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md rounded-[var(--radius-panel)] border border-border-subtle bg-panel p-6 shadow-[var(--shadow-panel)]">
          <h1 className="text-[1rem] font-semibold tracking-[-0.015em] text-ink">
            room.exe workspace scaffold
          </h1>
          <p className="mt-2 text-[0.875rem] text-muted">
            Architectural Blueprint tokens, typography, and frozen geometry contracts are ready for Wave 1 modules.
          </p>
        </div>
      </section>
    </main>
  );
}
