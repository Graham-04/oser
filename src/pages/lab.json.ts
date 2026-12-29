import { buildCatalog } from "../lib/catalog";
import { tidy, tidyTitle } from "../lib/tidy";

export function GET() {
  const catalog = buildCatalog();
  for (const page of Object.values(catalog.pages)) {
    page.title = tidyTitle(page.title);
    page.body = tidy(page.body);
  }
  return Response.json(catalog);
}
