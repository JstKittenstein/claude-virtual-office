import { createDeps } from "../_shared/deps.ts";
import { heartbeat } from "../_shared/handlers.ts";

Deno.serve(heartbeat(createDeps()));
