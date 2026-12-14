import { z } from "zod";
import { ToolManifestSchema } from "./manifest";

/**
 * JSON Schema (2020-12) for tool.json / embedded metadata, generated from the
 * same Zod schema the runtime validates with. Input mode marks defaulted fields
 * such as `minToolboxVersion` and `permissions` as optional.
 */
export function getToolManifestJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(ToolManifestSchema, { io: "input" }) as Record<string, unknown>;
}
