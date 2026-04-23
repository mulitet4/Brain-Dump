export default function Loading() {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6">
      <div className="max-w-md text-center space-y-3">
        <h1 className="text-2xl md:text-3xl font-light tracking-tight text-foreground font-serif">
          Loading Brain Dump
        </h1>
        <p className="text-base text-muted-foreground font-light">
          Preparing your workspace...
        </p>
      </div>
      <div className="mt-8 flex items-center gap-2" aria-label="Loading">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-foreground/50 animate-pulse"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </div>
    </div>
  );
}
