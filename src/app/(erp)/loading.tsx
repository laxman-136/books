export default function ErpLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading module">
      {/* Header skeleton */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-default)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-3 w-28 rounded bg-[var(--bg-subtle)]" />
          <div className="h-7 w-52 rounded bg-[var(--bg-subtle)]" />
          <div className="h-3.5 w-80 max-w-full rounded bg-[var(--bg-subtle)]" />
        </div>
        <div className="h-9 w-32 rounded-md bg-[var(--bg-subtle)]" />
      </div>

      {/* KPI cards skeleton */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-3"
          >
            <div className="h-3.5 w-24 rounded bg-[var(--bg-subtle)]" />
            <div className="h-7 w-32 rounded bg-[var(--bg-subtle)]" />
          </div>
        ))}
      </div>

      {/* Workspace / table skeleton */}
      <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="h-9 w-64 rounded-md bg-[var(--bg-subtle)]" />
          <div className="h-9 w-36 rounded-md bg-[var(--bg-subtle)]" />
        </div>
        <div className="space-y-2.5 pt-2">
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <div
              key={row}
              className="h-10 w-full rounded-md bg-[var(--bg-subtle)]/75"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
