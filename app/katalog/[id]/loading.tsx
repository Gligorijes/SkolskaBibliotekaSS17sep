export default function BookLoading() {
  return (
    <div className="space-y-8" role="status" aria-busy="true" aria-label="Učitavanje knjige">
      <div className="skeleton h-3 w-56" />
      <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="mx-auto w-44 space-y-4 lg:mx-0 lg:w-full">
          <div className="skeleton aspect-[2/3] w-full rounded-2xl" />
          <div className="skeleton h-28 w-full rounded-2xl" />
        </div>
        <div className="space-y-3">
          <div className="skeleton h-3 w-24" />
          <div className="skeleton h-9 w-3/4" />
          <div className="skeleton h-4 w-1/2" />
          <div className="skeleton mt-4 h-3 w-full" />
          <div className="skeleton h-3 w-11/12" />
          <div className="skeleton h-3 w-10/12" />
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="skeleton h-16 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
