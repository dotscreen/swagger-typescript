var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
/**
 * A `$ref` that names a whole component, like `#/components/schemas/Airing`,
 * has exactly three segments after `#`. Generators turn these into named types.
 * Anything deeper (for example `#/components/schemas/Airing/properties/start`)
 * points inside a component and has no type of its own, so it must be inlined.
 */
const COMPONENT_REF_DEPTH = 3;
function isObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
/** Decodes a local JSON Pointer (`#/a/b~1c`) into its segments. */
function getPointerSegments($ref) {
    if (!$ref.startsWith("#/")) {
        return undefined;
    }
    return $ref
        .slice(2)
        .split("/")
        .map((segment) => decodeURIComponent(segment).replace(/~1/g, "/").replace(/~0/g, "~"));
}
function isDeepLocalRef($ref) {
    if (typeof $ref !== "string") {
        return false;
    }
    const segments = getPointerSegments($ref);
    return !!segments && segments.length > COMPONENT_REF_DEPTH;
}
function resolvePointer(root, segments) {
    let current = root;
    for (const segment of segments) {
        if (Array.isArray(current)) {
            current = current[Number(segment)];
        }
        else if (isObject(current)) {
            current = current[segment];
        }
        else {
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
function inlineDeepRefs(input) {
    const root = input;
    const visit = (node, refStack) => {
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
            const { $ref: _omit } = node, siblings = __rest(node, ["$ref"]);
            const resolved = visit(target, [...refStack, $ref]);
            return Object.assign(Object.assign({}, resolved), visit(siblings, refStack));
        }
        const result = {};
        for (const [key, value] of Object.entries(node)) {
            result[key] = visit(value, refStack);
        }
        return result;
    };
    return visit(root, []);
}
export { inlineDeepRefs };
//# sourceMappingURL=inlineDeepRefs.mjs.map