import { createDeps } from "../_shared/deps.ts";
import { createPairingCode } from "../_shared/handlers.ts";

Deno.serve(createPairingCode(createDeps()));
