import type { SwaggerJson } from "../types.mjs";
/**
 * Replaces every local `$ref` that points inside a component (deeper than
 * `#/components/{kind}/{name}`) with a copy of the schema it targets. Keys set
 * next to the `$ref` (such as `description`) override the target's keys.
 * References to whole components are kept as they are, so named types are
 * unchanged. Returns a new document; the input is not modified.
 */
declare function inlineDeepRefs<T extends SwaggerJson>(input: T): T;
export { inlineDeepRefs };
//# sourceMappingURL=inlineDeepRefs.d.mts.map