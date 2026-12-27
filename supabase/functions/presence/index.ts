import { createDeps } from "../_shared/deps.ts";
import { presence } from "../_shared/handlers.ts";

Deno.serve(presence(createDeps()));
