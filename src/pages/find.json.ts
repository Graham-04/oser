import { libraryIndex } from "../lib/library";
import { tidyTitle } from "../lib/tidy";
export function GET() {
  return Response.json(
    libraryIndex.map((item) => ({ ...item, title: tidyTitle(item.title) })),
  );
}
