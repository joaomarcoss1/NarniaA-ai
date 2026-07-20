export default function Loading() {
  return (
    <div className="space-y-5">
      <div className="h-36 animate-pulse rounded-[2rem] bg-narnia-100/80" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="h-28 animate-pulse rounded-3xl bg-white/80" />
        ))}
      </div>
      <div className="h-48 animate-pulse rounded-3xl bg-white/80" />
    </div>
  );
}
