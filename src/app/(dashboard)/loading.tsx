export default function DashboardLoading() {
  return (
    <div className="flex-1 p-lg md:p-2xl flex flex-col gap-xl max-w-6xl w-full animate-pulse">
      <div className="h-8 w-56 rounded-[4px] bg-surface-container" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-sm md:gap-lg">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 rounded-[4px] border border-outline-variant bg-surface-container-lowest"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-xl">
        <div className="lg:col-span-2 h-72 rounded-[4px] border border-outline-variant bg-surface-container-lowest" />
        <div className="h-72 rounded-[4px] border border-outline-variant bg-surface-container-lowest" />
      </div>
    </div>
  );
}
