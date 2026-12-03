import { Icon } from "@/components/ui/Icon";
import type { DocListing } from "@/lib/documents";

/** A list of downloadable PDFs. Plain links, so they work without JavaScript. */
export function DocumentList({ docs, empty }: { docs: DocListing[]; empty: string }) {
  if (!docs.length) return <p className="text-sm text-on-surface-variant">{empty}</p>;
  return (
    <ul className="divide-y divide-outline-variant/40">
      {docs.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center gap-3 py-2.5">
          <Icon name="picture_as_pdf" className="text-secondary" size={24} />
          <div className="min-w-0 flex-[1_1_10rem]">
            <p className="font-bold text-on-surface">{d.title}</p>
            <p className="text-xs text-on-surface-variant">{d.detail}</p>
          </div>
          <a
            href={d.href}
            download
            className="inline-flex items-center gap-1 rounded-lg border-2 border-outline-variant px-3 py-1.5 text-xs font-bold text-on-surface hover:border-secondary hover:text-secondary"
          >
            <Icon name="download" size={16} /> Download PDF
          </a>
        </li>
      ))}
    </ul>
  );
}
