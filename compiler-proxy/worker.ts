import { serve } from "./proxy.ts";
import { snapshot } from "./snapshot.ts";

export default {
  fetch(request, env) {
    return serve(request, env.COMPILER_URL, fetch, (root, path, headers) =>
      snapshot(env.BUILDS, request, root, path, headers),
    );
  },
} satisfies ExportedHandler<Env>;
