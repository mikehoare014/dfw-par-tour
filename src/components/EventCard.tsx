import type { Event } from "@/lib/db";

const FORMAT_LABELS: Record<string, string> = {
  "2-man": "2-Man",
  "4-man": "4-Man",
  scramble: "Scramble",
  qualifier: "Qualifier",
  "stroke play": "Stroke Play",
  "match play": "Match Play",
  stableford: "Stableford",
};

const FORMAT_BADGE: Record<string, string> = {
  "2-man": "bg-blue-100 text-blue-800",
  "4-man": "bg-purple-100 text-purple-800",
  scramble: "bg-emerald-100 text-emerald-800",
  qualifier: "bg-orange-100 text-orange-800",
  "stroke play": "bg-yellow-100 text-yellow-800",
  "match play": "bg-red-100 text-red-800",
  stableford: "bg-teal-100 text-teal-800",
};

const FORMAT_BORDER: Record<string, string> = {
  "2-man": "border-l-blue-400",
  "4-man": "border-l-purple-400",
  scramble: "border-l-emerald-400",
  qualifier: "border-l-orange-400",
  "stroke play": "border-l-yellow-400",
  "match play": "border-l-red-400",
  stableford: "border-l-teal-400",
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function EventCard({ event }: { event: Event }) {
  const badgeClass = event.format && FORMAT_BADGE[event.format]
    ? FORMAT_BADGE[event.format]
    : "bg-gray-100 text-gray-600";

  const badgeLabel = event.format && FORMAT_LABELS[event.format]
    ? FORMAT_LABELS[event.format]
    : event.format ?? "Individual";

  const borderClass = event.format && FORMAT_BORDER[event.format]
    ? FORMAT_BORDER[event.format]
    : "border-l-gray-200";

  return (
    <div className={`bg-white rounded-lg border border-gray-200 border-l-4 ${borderClass} px-5 py-4 shadow-sm hover:shadow-md transition-shadow`}>
      <div className="flex items-start justify-between gap-4">
        {/* Left: info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide">
              {event.courseName}
            </span>
            <span className="text-gray-300 text-xs">·</span>
            <span className="text-xs text-gray-400">{formatDate(event.date)}</span>
          </div>
          <h2 className="mt-1 text-base font-semibold text-gray-900 leading-snug">
            {event.name}
          </h2>
          {event.description && (
            <p className="mt-1 text-sm text-gray-500 line-clamp-2">
              {event.description}
            </p>
          )}
        </div>

        {/* Right: badge + price */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${badgeClass}`}>
            {badgeLabel}
          </span>
          {event.price && (
            <span className="text-sm font-semibold text-gray-700">{event.price}</span>
          )}
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-gray-100">
        <a
          href={event.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-green-800 hover:text-green-600 uppercase tracking-wide hover:underline"
        >
          View &amp; Register →
        </a>
      </div>
    </div>
  );
}
