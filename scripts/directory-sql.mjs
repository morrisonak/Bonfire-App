// Print a repeatable metadata import. Preserve sync history and cached opportunities.
import directory from "../app/config/directory.json" with { type: "json" };
const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
for (const [domain, [name, category, region, kind, label]] of Object.entries(directory)) {
  if (kind !== "external" && !/^[a-z0-9-]+\.bonfirehub\.com$/.test(domain)) throw Error(domain);
  const values = [domain, name, label, category, region, kind].map(quote).join(",");
  console.log(
    `INSERT INTO agency_directory (domain,agency_name,directory_name,category,region,kind) VALUES (${values}) ON CONFLICT(domain) DO UPDATE SET agency_name=excluded.agency_name,directory_name=excluded.directory_name,category=excluded.category,region=excluded.region,kind=excluded.kind;`,
  );
}
