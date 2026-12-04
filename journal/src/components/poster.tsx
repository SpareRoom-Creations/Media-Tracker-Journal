// Poster image that works inside a Claude page. TMDB image URLs can't load
// there directly, so they're fetched through the TMDB connector and shown
// from memory. Posters already saved to the page's storage load as normal.
import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { posterObjectUrl } from "@/lib/tmdb";

const isTmdb = (src?: string | null) => !!src && /^https:\/\/image\.tmdb\.org\//.test(src);

export default function Poster({ src, alt, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { src?: string | null }) {
  const [resolved, setResolved] = useState<string | undefined>(isTmdb(src) ? undefined : src ?? undefined);

  useEffect(() => {
    if (!isTmdb(src)) { setResolved(src ?? undefined); return; }
    let alive = true;
    setResolved(undefined);
    posterObjectUrl(src!).then((u) => { if (alive) setResolved(u ?? undefined); });
    return () => { alive = false; };
  }, [src]);

  if (!resolved) return <div aria-label={alt} className={`${rest.className ?? ""} bg-muted animate-pulse`} />;
  return <img src={resolved} alt={alt} {...rest} />;
}
