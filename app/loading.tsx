export default function Loading() {
  return (
    <div className="min-h-screen bg-[#000000] pt-24 pb-20 px-5 md:px-12 lg:px-16 max-w-[1920px] mx-auto">
      {/* Top thin progress shimmer */}
      <div className="fixed top-0 left-0 right-0 h-[2px] z-[60] overflow-hidden bg-white/[0.04]">
        <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-sage-400 to-transparent animate-pulse" />
      </div>

      {/* Header Skeleton */}
      <div className="flex items-center gap-3 mb-8">
        <div className="w-1 h-6 bg-sage-500/60 rounded-full" />
        <div className="h-7 w-44 rounded-lg bg-white/[0.06]" />
      </div>

      {/* Grid Skeleton */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4 md:gap-5">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="space-y-2.5">
            <div className="aspect-[2/3] w-full rounded-xl bg-white/[0.05] border border-white/[0.04]" />
            <div className="h-3.5 w-3/4 rounded bg-white/[0.05]" />
            <div className="h-2.5 w-1/2 rounded bg-white/[0.03]" />
          </div>
        ))}
      </div>
    </div>
  );
}
