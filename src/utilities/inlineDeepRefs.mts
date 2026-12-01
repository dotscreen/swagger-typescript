import type { SwaggerJson } from "../types.mjs";

/**
 * A `$ref` that names a whole component, like `#/components/schemas/Airing`,
 * has exactly three segments after `#`. Generators turn these into named types.
 * Anything deeper (for example `#/components/schemas/Airing/properties/start`)
 * points inside a component and has no type of its own, so it must be inlined.
 */
const COMPONENT_REF_DEPTH = 3;

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Decodes a local JSON Pointer (`#/a/b~1c`) into its segments. */
function getPointerSegments($ref: string): string[] | undefined {
  if (!$ref.startsWith("#/")) {
    return undefined;
  }

  return $ref
    .slice(2)
    .split("/")
    .map((segment) =>
      decodeURIComponent(segment).replace(/~1/g, "/").replace(/~0/g, "~"),
    );
}

function isDeepLocalRef($ref: unknown): $ref is string {
  if (typeof $ref !== "string") {
    return false;
  }
  const segments = getPointerSegments($ref);
  return !!segments && segments.length > COMPONENT_REF_DEPTH;
}

function resolvePointer(root: unknown, segments: string[]): unknown {
  let current: unknown = root;
  for (const segment of segments) {
    if (Array.isArray(current)) {
      current = current[Number(segment)];
    } else if (isObject(current)) {
      current = current[segment];
    } else {
      return undefined;
    }
  }
  return current;
}

/**
 * Replaces every local `$ref` that points inside a component (deeper than
 * `#/components/{kind}/{name}`) with a copy of the schema it targets. Keys set
 * next to the `$ref` (such as `description`) override the target's keys.
 * References to whole components are kept as they are, so named types are
 * unchanged. Returns a new document; the input is not modified.
 */
function inlineDeepRefs<T extends SwaggerJson>(input: T): T {
  const root = input as unknown;

  const visit = (node: unknown, refStack: string[]): unknown => {
    if (Array.isArray(node)) {
      return node.map((item) => visit(item, refStack));
    }

    if (!isObject(node)) {
      return node;
    }

    const { $ref } = node;

    if (isDeepLocalRef($ref)) {
      const target = resolvePointer(root, getPointerSegments($ref) || []);

      if (!isObject(target) || refStack.includes($ref)) {
        // Unresolvable or circular: keep the reference rather than loop.
        return node;
      }

      const { $ref: _omit, ...siblings } = node;
      const resolved = visit(target, [...refStack, $ref]) as JsonObject;
      return { ...resolved, ...(visit(siblings, refStack) as JsonObject) };
    }

    const result: JsonObject = {};
    for (const [key, value] of Object.entries(node)) {
      result[key] = visit(value, refStack);
    }
    return result;
  };

  return visit(root, []) as T;
}

export { inlineDeepRefs };
