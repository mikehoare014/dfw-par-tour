import { getUpcomingEvents } from "@/lib/db";
import EventCard from "@/components/EventCard";

export const dynamic = "force-dynamic";

export default function Home() {
  const events = getUpcomingEvents();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto px-4 py-6">
          <h1 className="text-2xl font-bold text-gray-900">DFW Par Tour</h1>
          <p className="mt-1 text-sm text-gray-500">
            Upcoming golf tournaments in the Dallas-Fort Worth area
          </p>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-3xl mx-auto px-4 py-8">
        {events.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-gray-500 text-lg">No upcoming events found.</p>
            <p className="text-gray-400 text-sm mt-2">
              Run <code className="font-mono bg-gray-100 px-1 rounded">npx tsx scripts/scrape.ts</code> to populate the database.
            </p>
          </div>
        ) : (
          <>
            <p className="text-sm text-gray-500 mb-4">
              {events.length} upcoming event{events.length !== 1 ? "s" : ""}
            </p>
            <div className="flex flex-col gap-4">
              {events.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          </>
        )}
      </main>

      <footer className="max-w-3xl mx-auto px-4 py-8 text-center text-xs text-gray-400">
        Data scraped from course websites. Always verify details directly with the course.
      </footer>
    </div>
  );
}
