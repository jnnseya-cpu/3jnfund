/** Research sources the AI actually retrieved, shown so readers can check the evidence. */
export function SourceList({ sources, label = 'Research sources' }: { sources?: { title?: string; url: string }[] | null; label?: string }) {
  // Only web links are shown (never javascript: or other schemes, whatever the AI wrote).
  sources = sources?.filter((s) => typeof s?.url === 'string' && /^https?:\/\//i.test(s.url));
  if (!sources?.length) return null;
  const host = (u: string) => {
    try {
      return new URL(u).hostname.replace(/^www\./, '');
    } catch {
      return u;
    }
  };
  return (
    <details className="group mt-4 rounded-xl bg-white/[0.03] px-4 py-3 text-sm">
      <summary className="cursor-pointer list-none font-semibold">
        {label} ({sources.length}) <span className="text-[hsl(var(--lux-faint))] group-open:hidden">· show</span>
      </summary>
      <ol className="mt-2 space-y-1.5">
        {sources.map((s, i) => (
          <li key={s.url + i} className="flex min-w-0 gap-2">
            <span className="tnum shrink-0 text-[hsl(var(--lux-faint))]">{i + 1}.</span>
            <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 break-words text-[#d9c99f] hover:underline">
              {s.title || host(s.url)} <span className="text-[hsl(var(--lux-faint))]">· {host(s.url)}</span>
            </a>
          </li>
        ))}
      </ol>
    </details>
  );
}
