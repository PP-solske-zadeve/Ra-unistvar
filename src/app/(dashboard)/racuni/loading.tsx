export default function RacuniLoading() {
  return (
    <div className="flex-1 p-lg md:p-2xl flex flex-col gap-xl max-w-6xl w-full animate-pulse">
      <div className="h-8 w-56 rounded-[4px] bg-surface-container" />
      <div className="h-10 w-full rounded-[4px] bg-surface-container-low" />
      <div className="rounded-[4px] border border-outline-variant bg-surface-container-lowest p-xl flex flex-col gap-md">
        <div className="h-10 rounded-[4px] bg-surface-container" />
        <div className="h-10 rounded-[4px] bg-surface-container-low" />
        <div className="h-10 rounded-[4px] bg-surface-container-low" />
        <div className="h-10 rounded-[4px] bg-surface-container-low" />
      </div>
    </div>
  );
}
