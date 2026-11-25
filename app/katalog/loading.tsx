export default function CatalogLoading() {
  return (
    <div className="space-y-6" role="status" aria-busy="true" aria-label="Učitavanje kataloga">
      <div className="space-y-2.5">
        <div className="skeleton h-3 w-28" />
        <div className="skeleton h-9 w-52" />
        <div className="skeleton h-3 w-full max-w-md" />
      </div>
      <div className="skeleton h-14 w-full rounded-2xl" />
      <div className="skeleton h-24 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="space-y-2.5">
            <div className="skeleton aspect-[2/3] w-full rounded-2xl" />
            <div className="skeleton h-3 w-4/5" />
            <div className="skeleton h-3 w-2/3" />
            <div className="skeleton h-2.5 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}
