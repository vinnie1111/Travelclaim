// Shown the instant a menu link or button is tapped, while the next screen loads.
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <div className="skeleton h-3.5 w-24" />
        <div className="skeleton h-8 w-40" />
      </div>
      <div className="skeleton h-11 w-full rounded-full" />
      <div className="card divide-y divide-line overflow-hidden">
        {[0, 1, 2].map(i => (
          <div key={i} className="flex items-center gap-3 px-5 py-4">
            <div className="flex-1 space-y-2">
              <div className="skeleton h-4 w-28" />
              <div className="skeleton h-3 w-44" />
            </div>
            <div className="skeleton h-5 w-14" />
          </div>
        ))}
      </div>
    </div>
  );
}
