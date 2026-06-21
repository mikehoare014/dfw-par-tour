import type { Event } from "@/lib/db";

const FORMAT_LABELS: Record<string, string> = {
  "2-man": "2-Man",
  "4-man": "4-Man",
  scramble: "Scramble",
  qualifier: "Qualifier",
  "stroke play": "Stroke Play",
  "match play": "Match Play",
};

const FORMAT_COLORS: Record<string, string> = {
  "2-man": "bg-blue-100 text-blue-800",
  "4-man": "bg-purple-100 text-purple-800",
  scramble: "bg-green-100 text-green-800",
  qualifier: "bg-orange-100 text-orange-800",
  "stroke play": "bg-yellow-100 text-yellow-800",
  "match play": "bg-red-100 text-red-800",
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
  const badgeClass =
    event.format && FORMAT_COLORS[event.format]
      ? FORMAT_COLORS[event.format]
      : "bg-gray-100 text-gray-700";

  const badgeLabel =
    event.format && FORMAT_LABELS[event.format]
      ? FORMAT_LABELS[event.format]
      : event.format ?? "Event";

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-500">{event.courseName}</p>
          <h2 className="mt-1 text-lg font-semibold text-gray-900 leading-snug">
            {event.name}
          </h2>
          <p className="mt-1 text-sm text-gray-500">{formatDate(event.date)}</p>
          {event.description && (
            <p className="mt-2 text-sm text-gray-600 line-clamp-2">
              {event.description}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2 shrink-0">
          <span
            className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold ${badgeClass}`}
          >
            {badgeLabel}
          </span>
          {event.price && (
            <span className="text-sm font-medium text-gray-700">{event.price}</span>
          )}
        </div>
      </div>
      <div className="mt-4">
        <a
          href={event.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-medium text-green-700 hover:text-green-900 hover:underline"
        >
          View &amp; register →
        </a>
      </div>
    </div>
  );
}
