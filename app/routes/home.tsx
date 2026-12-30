import { useLoaderData, useSearchParams, useNavigation, type ShouldRevalidateFunctionArgs } from "react-router";
import { useState, useEffect, useRef, useMemo } from "react";
import type { Route } from "./+types/home";
import type { AgencyData, SortOption } from "~/lib/types";
import { agencies } from "~/config/agencies";
import { readCachedAgencies } from "~/lib/cache-store";
import { getDaysUntilClose, portalDate } from "~/lib/date-utils";
import { Navbar } from "~/components/navbar";
import { AgencySelector } from "~/components/agency-selector";
import { SearchFilters } from "~/components/search-filters";
import { ProjectCard } from "~/components/project-card";
import { Button } from "~/components/ui/button";
import { exportProjectsToCSV } from "~/lib/export-utils";
import { Download } from "lucide-react";
import { PaginationControls } from "~/components/pagination-controls";

// --- Meta Tags ---
export function meta({}: Route.MetaArgs) {
  return [
    { title: "Open Opportunities" },
    {
      name: "description",
      content: "View open procurement opportunities from multiple agencies.",
    },
  ];
}

function clampInt(value: number, { min, max }: { min: number; max: number }) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

function parseSort(value: string | null): SortOption {
  if (value === "close-date-asc" || value === "close-date-desc" || value === "agency-name") {
    return value;
  }
  return "close-date-asc";
}

// --- Server-side Loader ---
export async function loader({ request, context }: Route.LoaderArgs) {
  const { env } = context.cloudflare;
  const url = new URL(request.url);

  const sortBy = parseSort(url.searchParams.get("sort"));

  const withinRaw = url.searchParams.get("within");
  const closingWithinDays = withinRaw ? Number(withinRaw) : undefined;

  const pageRaw = Number(url.searchParams.get("page") ?? "1");
  const page = clampInt(pageRaw, { min: 1, max: 9999 });

  const pageSizeRaw = Number(url.searchParams.get("pageSize") ?? "20");
  const pageSize = clampInt(pageSizeRaw, { min: 5, max: 200 });

  // Keep the full selector available even when the URL targets a single buyer.
  const cached = await readCachedAgencies(env.DB);
  const results: AgencyData[] = agencies.map(a => {
    const row=cached.get(a.name);
    return {
      name:a.name, baseUrl:a.baseUrl, projects:row?.data.projects ?? [],
      departments:row?.data.departments ?? {}, error:row?.data.error ?? null,
      status:a.external ? "External" : row?.status ?? "Pending"
    };
  });

  return {
    results,
    state: {
      sortBy,
      closingWithinDays,
      page,
      pageSize,
    },
  };
}

// --- Prevent unnecessary re-fetches when only client-side filters change ---
export function shouldRevalidate({ currentUrl, nextUrl }: ShouldRevalidateFunctionArgs) {
  return currentUrl.pathname !== nextUrl.pathname;
}

// --- React Component ---
export default function Home() {
  const { results: data, state: defaultState } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigation = useNavigation();
  const [errorBannerDismissed, setErrorBannerDismissed] = useState(false);

  // URL is the source of truth; loader state gives SSR defaults.
  const selectedAgencyName = searchParams.get("agency") ?? "all";
  const searchFromURL = searchParams.get("q") ?? "";
  const sortBy = parseSort(searchParams.get("sort") ?? defaultState.sortBy);

  // Local state for debounced search input
  const [searchInput, setSearchInput] = useState(searchFromURL);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep a ref to the latest searchParams so the debounce callback
  // never reads stale URL state (avoids overwriting other filter changes).
  const searchParamsRef = useRef(searchParams);
  useEffect(() => {
    searchParamsRef.current = searchParams;
  }, [searchParams]);

  // Sync local input when URL changes (e.g. back/forward navigation)
  useEffect(() => {
    setSearchInput(searchFromURL);
  }, [searchFromURL]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const withinRaw = searchParams.get("within");
  const closingWithinDays = withinRaw
    ? Number(withinRaw)
    : defaultState.closingWithinDays;

  const page = clampInt(Number(searchParams.get("page") ?? defaultState.page), {
    min: 1,
    max: 9999,
  });
  const pageSize = clampInt(
    Number(searchParams.get("pageSize") ?? defaultState.pageSize),
    { min: 5, max: 200 }
  );

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(searchParams);

    if (!value || value.trim() === "") {
      next.delete(key);
    } else {
      next.set(key, value);
    }

    // If any filter changes, reset page.
    if (["agency", "q", "sort", "within", "pageSize"].includes(key)) {
      next.set("page", "1");
    }

    setSearchParams(next, { replace: false });
  };

  const setPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(nextPage));
    setSearchParams(next, { replace: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSearchChange = (value: string) => {
    setSearchInput(value);

    // Clear existing timer
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    // Set new timer to update URL after 300ms.
    // Reads from searchParamsRef so we always merge with the latest URL state,
    // and uses replace: true so typing doesn't spam browser history.
    debounceTimerRef.current = setTimeout(() => {
      const next = new URLSearchParams(searchParamsRef.current);
      if (!value || value.trim() === "") {
        next.delete("q");
      } else {
        next.set("q", value);
      }
      next.set("page", "1");
      setSearchParams(next, { replace: true });
    }, 300);
  };

  // Handle "All Agencies" view
  const isAllAgenciesView = selectedAgencyName === "all";

  const selectedAgency = isAllAgenciesView
    ? undefined
    : data.find((agency) => agency.name === selectedAgencyName);

  // Get projects to display (either from single agency or all agencies)
  const projectsWithAgency = useMemo(
    () =>
      isAllAgenciesView
        ? data.flatMap((agency) =>
            agency.projects.map((project) => ({
              project,
              agencyData: agency,
            }))
          )
        : selectedAgency
          ? selectedAgency.projects.map((project) => ({
              project,
              agencyData: selectedAgency,
            }))
          : [],
    [isAllAgenciesView, data, selectedAgency]
  );

  // Filter and sort projects (use URL search, not local input)
  const filteredProjectsWithAgency = useMemo(() => {
    const query = searchFromURL.trim().toLowerCase();

    // Filter: text search + closing date
    let filtered = projectsWithAgency;

    if (query) {
      filtered = filtered.filter(({ project, agencyData }) =>
        agencyData.name.toLowerCase().includes(query) ||
        project.ProjectName?.toLowerCase().includes(query) ||
        project.ReferenceID?.toLowerCase().includes(query) ||
        project.Description?.toLowerCase().includes(query)
      );
    }

    if (closingWithinDays) {
      filtered = filtered.filter(({ project }) => {
        const days = getDaysUntilClose(project.DateClose);
        return days >= 0 && days <= closingWithinDays;
      });
    }

    // Pre-compute date timestamps for sort performance
    const dateCache = new Map<string, number>();
    const getDateTs = (dateStr: string, fallback: number) => {
      if (!dateStr) return fallback;
      let ts = dateCache.get(dateStr);
      if (ts === undefined) {
        ts = portalDate(dateStr).getTime();
        dateCache.set(dateStr, ts);
      }
      return ts;
    };

    // Sort
    const sorted = [...filtered];
    switch (sortBy) {
      case "close-date-asc":
        sorted.sort((a, b) =>
          getDateTs(a.project.DateClose, Infinity) - getDateTs(b.project.DateClose, Infinity)
        );
        break;
      case "close-date-desc":
        sorted.sort((a, b) =>
          getDateTs(b.project.DateClose, 0) - getDateTs(a.project.DateClose, 0)
        );
        break;
      case "agency-name":
        sorted.sort((a, b) =>
          a.agencyData.name.localeCompare(b.agencyData.name)
        );
        break;
    }

    return sorted;
  }, [projectsWithAgency, searchFromURL, closingWithinDays, sortBy]);

  const total = filteredProjectsWithAgency.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = clampInt(page, { min: 1, max: totalPages });

  const startIndex = (safePage - 1) * pageSize;
  const endIndexExclusive = Math.min(startIndex + pageSize, total);

  const paged = filteredProjectsWithAgency.slice(startIndex, endIndexExclusive);

  // Dynamic page title
  useEffect(() => {
    const label = isAllAgenciesView
      ? `All Agencies (${total})`
      : selectedAgencyName;
    document.title = `${label} - Open Opportunities`;
  }, [isAllAgenciesView, selectedAgencyName, total]);

  // Compute error counts for the all-agencies banner
  const agenciesWithErrors = isAllAgenciesView
    ? data.filter((a) => a.error)
    : [];

  return (
    <div className="flex flex-col min-h-screen bg-gray-50 dark:bg-gray-950">
      <Navbar selectedAgency={selectedAgency} allAgencies={data} />

      <main
        id="main-content"
        className={`flex-1 flex flex-col gap-6 max-w-4xl mx-auto p-6${navigation.state === "loading" ? " opacity-50 pointer-events-none" : ""}`}
      >
        <h1 className="text-3xl font-bold text-center text-gray-900 dark:text-gray-100">
          Open Opportunities
        </h1>

        {/* Agency Selector */}
        <div className="flex justify-center">
          <AgencySelector
            agencies={data}
            selected={selectedAgencyName}
            onChange={(val) => setParam("agency", val)}
          />
        </div>

        <p className="text-center text-xs text-gray-600 dark:text-gray-400">
          {data.filter(a=>a.status==="Synced"||a.status==="Cached").length} of {agencies.filter(a=>!a.external).length} portals cached · {agencies.filter(a=>a.external).length} external directories
        </p>
        {selectedAgency && <a className="text-center text-blue-700 dark:text-blue-300 underline" href={selectedAgency.baseUrl.replace("/opportunities/","/")} target="_blank" rel="noreferrer">Visit {selectedAgency.name} ↗</a>}

        {/* Error banner for all agencies view */}
        {isAllAgenciesView && agenciesWithErrors.length > 0 && !errorBannerDismissed && (
          <div className="bg-yellow-100 dark:bg-yellow-900/30 border border-yellow-400 dark:border-yellow-600 text-yellow-800 dark:text-yellow-300 px-4 py-3 rounded flex items-center justify-between">
            <span>
              {agenciesWithErrors.length} of {data.length} agencies could not be loaded. Data may be incomplete.
            </span>
            <button
              type="button"
              onClick={() => setErrorBannerDismissed(true)}
              className="ml-4 text-yellow-800 dark:text-yellow-300 hover:opacity-70 font-bold"
              aria-label="Dismiss error banner"
            >
              &times;
            </button>
          </div>
        )}

        {/* Search, Filter, and Sort Controls */}
        <div className="flex justify-center">
          <SearchFilters
            search={searchInput}
            onSearchChange={handleSearchChange}
            sortBy={sortBy}
            onSortChange={(val) => setParam("sort", val)}
            closingWithinDays={closingWithinDays}
            onClosingWithinDaysChange={(val) =>
              setParam("within", val === undefined ? undefined : String(val))
            }
          />
        </div>

        {/* Error Display */}
        {selectedAgency?.error && (
          <div className="bg-yellow-100 dark:bg-yellow-900/30 border border-yellow-400 dark:border-yellow-600 text-yellow-800 dark:text-yellow-300 px-4 py-3 rounded">
            <strong>Warning:</strong> Could not load data for {" "}
            {selectedAgency.name}. Error: {selectedAgency.error}
          </div>
        )}

        {/* Results Count and Export */}
        <div aria-live="polite">
          {total > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <p className="text-sm text-gray-600 dark:text-gray-400">
                Showing {startIndex + 1}-{endIndexExclusive} of {total}{" "}
                {total === 1 ? "opportunity" : "opportunities"}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => exportProjectsToCSV(filteredProjectsWithAgency)}
                className="gap-2"
              >
                <Download className="h-4 w-4" />
                Export to CSV
              </Button>
            </div>
          )}
        </div>

        {/* Project List */}
        {total > 0 ? (
          <>
            <div className="flex flex-col gap-6 mt-6">
              {paged.map(({ project, agencyData }) => (
                <ProjectCard
                  key={`${agencyData.name}-${project.ProjectID}`}
                  project={project}
                  agencyData={agencyData}
                  showAgencyName={isAllAgenciesView}
                />
              ))}
            </div>

            <PaginationControls
              page={safePage}
              totalPages={totalPages}
              onPageChange={setPage}
            />
          </>
        ) : (
          <div className="flex flex-col items-center gap-4 mt-6 p-8 bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 shadow-sm">
            <p className="text-center text-gray-500 dark:text-gray-400">
              {selectedAgency?.status==="External" ? "This directory publishes opportunities on its own website." :
               selectedAgency?.status==="Pending" ? "This portal is waiting for its first refresh." :
               selectedAgency?.error ? "This portal has no available results right now." :
               "No projects found matching your filters."}
            </p>
            <Button
              variant="outline"
              onClick={() => {
                const next = new URLSearchParams();
                if (selectedAgencyName !== "all") {
                  next.set("agency", selectedAgencyName);
                }
                setSearchParams(next, { replace: false });
                setSearchInput("");
              }}
            >
              Clear all filters
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
