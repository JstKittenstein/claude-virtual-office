import { createDeps } from "../_shared/deps.ts";
import { pairDevice } from "../_shared/handlers.ts";

Deno.serve(pairDevice(createDeps()));
