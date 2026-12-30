import { useMemo, useState } from "react";
import { agencies, categoryLabels } from "~/config/agencies";
import type { AgencyData } from "~/lib/types";

interface AgencySelectorProps {
  agencies: AgencyData[];
  selected: string;
  onChange: (name: string) => void;
}

export function AgencySelector({ agencies: data, selected, onChange }: AgencySelectorProps) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const cache = useMemo(() => new Map(data.map((row) => [row.name, row])), [data]);
  const matches = useMemo(() => {
    const tokens = query.toLowerCase().trim().split(/\s+/);
    return agencies
      .filter((a) => {
        const text = [a.name, a.label, a.domain, a.region, categoryLabels[a.category]]
          .join(" ")
          .toLowerCase();
        return tokens.every((t) => text.includes(t));
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [query]);
  const current = agencies.find((a) => a.name === selected);
  const total = data.reduce((count, a) => count + a.projects.length, 0);
  const choose = (name: string) => {
    setExpanded(false);
    setQuery("");
    onChange(name);
  };
  return (
    <section
      aria-label="Agency selection"
      className="relative w-full max-w-lg text-sm text-gray-800 dark:text-gray-100"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setExpanded(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setExpanded(false);
      }}
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls="agency-options"
        onClick={() => setExpanded(!expanded)}
        className="flex w-full justify-between gap-3 items-center rounded-md border border-gray-300 bg-white dark:bg-gray-900 dark:border-gray-700 shadow-sm px-4 py-3 text-left font-medium"
      >
        {current?.name ?? `All agencies (${total})`}
        <span aria-hidden="true">▾</span>
      </button>
      {expanded && (
        <div
          id="agency-options"
          className="absolute z-30 w-full bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg shadow-xl mt-1 p-2"
        >
          <input
            type="search"
            aria-label="Find agency"
            placeholder="Search agency, state or portal…"
            className="w-full rounded-md border border-gray-300 dark:border-gray-700 p-2 mb-1"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            onClick={() => choose("all")}
            className="w-full p-2 text-left font-semibold hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            All agencies ({total})
          </button>
          <p className="text-xs text-gray-500 p-2" aria-live="polite">
            {matches.length} matching agencies
          </p>
          <div className="overflow-y-auto max-h-[40vh]">
            {matches.map((a) => {
              const entry = cache.get(a.name);
              return (
                <button
                  type="button"
                  key={a.domain}
                  onClick={() => choose(a.name)}
                  className="block w-full text-left p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <span className="font-medium">{a.name}</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">
                    {[
                      a.region,
                      a.domain,
                      a.external ? "External site" : entry?.status || "Pending",
                      entry?.projects.length ? entry.projects.length + " listings" : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
