# Bonfire App

A procurement opportunity aggregator that pulls open solicitations from 695 portals powered by Bonfire Hub. Search, filter, sort, and export opportunities across federal, state, county, city, university, healthcare, transit, and utility agencies.

[Open the live app](https://bonfire-app.jmorrison.workers.dev/)

![Open procurement opportunities with agency, date and status filters](docs/overview.jpg)

## Features

- **Multi-Agency Aggregation** - Fetches open opportunities from 695 portals in a single view
- **Search & Filter** - Search by project name, reference ID, or description; filter by days until close, category, or agency
- **Sorting** - Sort by close date, open date, agency name, or department
- **Export** - Download results as CSV or JSON
- **Agency Categories** - Federal, State, County, City, University, Healthcare, Transit, Utility, Regional, International
- **Edge Caching** - D1-backed rotation with 24-hour expiration
- **Dark Mode** - System-aware with manual toggle
- **Responsive** - Mobile and desktop layouts

## Tech Stack

- **Framework**: [React Router v7](https://reactrouter.com/) with SSR
- **Runtime**: [Cloudflare Workers](https://workers.cloudflare.com/) (edge compute)
- **Database**: [Cloudflare D1](https://developers.cloudflare.com/d1/) (SQLite)
- **UI**: [Tailwind CSS v4](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/)
- **Language**: TypeScript 5.7 (strict mode)
- **Package Manager**: [Bun](https://bun.sh/)
- **Linting**: [Biome](https://biomejs.dev/)
- **Testing**: [Vitest](https://vitest.dev/)

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) 1.0+
- A [Cloudflare](https://cloudflare.com/) account (for D1 and KV)

### Installation

```bash
bun install --frozen-lockfile
```

### Directory and data collection

The December 30, 2026 United States filter in Agency Explorer returned 698 unique domains. Of those, 692 are Bonfire portals and six are links to external publishers. Three additional legacy portals remain active. This is a snapshot of the directory filter. Some entries are sandbox or training portals. Categories are approximate.

Each key in `app/config/directory.json` is a domain. Values are display name, category, region, type and original directory name. Preserve the display name for existing D1 cache keys. A one-minute cron rotates through public `/PublicPortal/getOpenPublicOpportunitiesSectionData` calls with pacing and shared rate-limit cooldown. Both the app and RailScout use D1. The collector does not use browser sessions. Listings expire after 24 hours. Verify closing times at the agency.

### Database setup and directory updates

Use Node 22+ to generate the D1 import. The SQL upserts metadata without resetting sync history. Run the first command for new migrations.

```bash
wrangler d1 migrations apply bonfire-cache --remote
node scripts/directory-sql.mjs > /tmp/bonfire-directory.sql
wrangler d1 execute bonfire-cache --remote --file=/tmp/bonfire-directory.sql
```

### Production

```bash
bun run build
bun run deploy
```

## Project Structure

```
app/
  routes/
    home.tsx              # Main opportunities browser
  components/
    navbar.tsx            # Navigation with dark mode toggle
    agency-selector.tsx   # Searchable agency directory
    search-filters.tsx    # Search, filter, sort controls
    project-card.tsx      # Opportunity card
    pagination-controls.tsx
    ui/                   # shadcn/ui primitives
  config/
    agencies.ts           # Directory and API configuration
  lib/
    api-client.ts         # Bonfire Hub public JSON client
    project-utils.ts      # Filtering and sorting logic
    date-utils.ts         # Date formatting
    export-utils.ts       # CSV/JSON export
    types.ts              # TypeScript interfaces
workers/
  app.ts                  # Cloudflare Workers entry point
migrations/
  0001_cache_schema.sql   # D1 schema
  0002_directory.sql      # Agency metadata and collector state
```

## License

MIT
