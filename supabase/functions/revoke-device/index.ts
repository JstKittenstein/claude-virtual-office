import { createDeps } from "../_shared/deps.ts";
import { revokeDevice } from "../_shared/handlers.ts";

Deno.serve(revokeDevice(createDeps()));
