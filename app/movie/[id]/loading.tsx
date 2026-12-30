export default function MovieDetailLoading() {
  return (
    <div className="min-h-screen bg-[#060606] relative overflow-x-clip">
      <div className="fixed top-0 left-0 right-0 h-[2px] z-[60] overflow-hidden bg-white/[0.04]">
        <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-sage-400 to-transparent animate-pulse" />
      </div>

      <div className="relative z-20 flex flex-col justify-end min-h-[70vh] md:min-h-[78vh] pb-6 md:pb-10">
        <div className="container mx-auto px-6 md:px-14 lg:px-20">
          <div className="flex items-end gap-6 md:gap-8">
            <div className="hidden sm:block shrink-0 w-40 md:w-52 lg:w-60 aspect-[2/3] rounded-xl bg-white/[0.05] border border-white/[0.06]" />
            <div className="flex-1 min-w-0 space-y-4">
              <div className="h-12 md:h-16 w-64 md:w-96 rounded-xl bg-white/[0.07]" />
              <div className="h-4 w-56 rounded bg-white/[0.05]" />
              <div className="space-y-2 max-w-xl">
                <div className="h-3.5 w-full rounded bg-white/[0.04]" />
                <div className="h-3.5 w-4/5 rounded bg-white/[0.04]" />
              </div>
              <div className="flex items-center gap-3 pt-1">
                <div className="h-10 w-28 rounded-lg bg-white/[0.12]" />
                <div className="h-10 w-10 rounded-lg bg-white/[0.06]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
