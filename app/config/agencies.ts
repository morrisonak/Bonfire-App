import type { Agency, AgencyCategory } from "../lib/types";
import directory from "./directory.json";

// Preserve existing display names and D1 keys while keeping the official names searchable.
export const agencies: Agency[] = Object.entries(directory).map(
  ([domain, [name, category, region, kind, label]]) => ({
    name,
    domain,
    region,
    label,
    category: category as AgencyCategory,
    external: kind === "external",
    apiUrl:
      kind === "external"
        ? ""
        : `https://${domain}/PublicPortal/getOpenPublicOpportunitiesSectionData`,
    baseUrl: kind === "external" ? `https://${domain}/` : `https://${domain}/opportunities/`,
  }),
);
export const byDomain = new Map(agencies.map((a) => [a.domain, a]));

export const categoryLabels: Record<AgencyCategory, string> = {
  federal: "Federal Agencies",
  state: "State Agencies",
  county: "Counties",
  city: "Cities",
  university: "Universities & Schools",
  healthcare: "Healthcare Systems",
  transit: "Transportation & Transit",
  utility: "Utilities & Power",
  regional: "Regional Agencies",
  international: "International",
};
