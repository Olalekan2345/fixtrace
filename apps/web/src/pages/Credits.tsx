import { useEffect } from "react";
import { ArrowUpRight } from "lucide-react";
import { CREDITS, MEDIA } from "@/lib/media";

export function CreditsPage() {
  useEffect(() => {
    document.title = "Photo credits · FIXTRACE";
  }, []);
  return (
    <div className="mx-auto max-w-[1100px] px-5 pb-24 pt-36 sm:px-8">
      <p className="eyebrow">Photo credits</p>
      <h1 className="display mt-6 text-[clamp(2.8rem,6vw,5rem)]">The photographs on this site</h1>
      <p className="mt-6 max-w-2xl text-[15.5px] leading-relaxed text-ash">
        Every photograph comes from Wikimedia Commons under the licence shown. FIXTRACE cropped and colour-graded each one; those adapted versions are shared
        under the same licence as the original. Crops leave out manufacturer badges, number plates and faces. No photograph shows a FIXTRACE user or customer.
      </p>
      <ul className="mt-14 border-t border-white/10">
        {CREDITS.map((c) => (
          <li key={c.name} className="grid gap-4 border-b border-white/10 py-6 sm:grid-cols-[96px_1fr_auto] sm:items-center">
            <img src={`/media/${c.name}-${MEDIA[c.name].widths[0]}.webp`} alt="" loading="lazy" className="h-20 w-24 rounded-[3px] object-cover" />
            <div className="min-w-0">
              <p className="text-[12px] text-stone">{c.usedFor}</p>
              <p className="mt-1 break-words text-[14.5px] text-bone">{c.title.replace(/\.(jpe?g|png|tiff?)$/i, "")}</p>
              <p className="mt-1 text-[13px] text-ash">
                By {c.author} ·{" "}
                <a href={c.licenseUrl} target="_blank" rel="noreferrer" className="link-draw">
                  {c.license}
                </a>{" "}
                · adapted (cropped, colour-graded)
              </p>
            </div>
            <a href={c.source} target="_blank" rel="noreferrer" className="link-draw inline-flex items-center gap-1 text-[13px] text-bone">
              Source <ArrowUpRight className="size-3.5" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
