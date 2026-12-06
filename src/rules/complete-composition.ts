import { nameOf, type Node } from "../lib/ast.ts";
import { importedFrom } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { type TemplateElement } from "../lib/template.ts";

type Part = string | string[];

interface Composition {
  element: TemplateElement;
  missing: Part[];
  opaque: boolean;
}

function isChildrenExpression(node: Node | undefined) {
  return (
    (node?.type === "Identifier" && nameOf(node) === "children") ||
    (node?.type === "MemberExpression" && nameOf(node.property) === "children")
  );
}

function hidesParts(element: TemplateElement, family: Set<string>) {
  return element.children().some((child) => {
    if (child.kind === "element") {
      const { name } = child.element;
      return name[0] !== name[0]?.toLowerCase() && !family.has(name);
    }
    return (
      child.kind === "expression" &&
      (child.expression.type === "Identifier" ||
        child.expression.type === "MemberExpression")
    );
  });
}

export const completeComposition = ratcheted<{
  parts?: Record<string, Part[]>;
  primitives: string[];
}>(
  {
    alias: { additionalProperties: { type: "string" }, type: "object" },
    parts: {
      additionalProperties: {
        items: {
          anyOf: [
            { type: "string" },
            { items: { type: "string" }, type: "array" },
          ],
        },
        type: "array",
      },
      type: "object",
    },
  },
  (file, { parts = {}, primitives }, report, { alias, template }) => {
    const open: Composition[] = [];
    const { collect, sources } = importedFrom(primitives, file, alias);
    return {
      ImportDeclaration: collect,
      ...template.visitor({
        element(element) {
          for (const composition of open) {
            composition.missing = composition.missing.filter(
              (part) =>
                !(Array.isArray(part) ? part : [part]).includes(element.name),
            );
          }
          const required = parts[element.name];
          if (required && sources.has(element.root ?? "")) {
            open.push({
              element,
              missing: [...required],
              opaque: element.spread,
            });
          }
        },
        elementExit(element) {
          const composition = open.at(-1);
          if (composition?.element.node !== element.node) {
            return;
          }
          open.pop();
          const { missing, opaque } = composition;
          const family = new Set([
            element.name,
            ...(parts[element.name] ?? []).flat(),
          ]);
          if (
            opaque ||
            missing.length === 0 ||
            hidesParts(composition.element, family)
          ) {
            return;
          }
          const listed = missing
            .map((part) => (Array.isArray(part) ? part.join(" or ") : part))
            .join(", ");
          report({
            message: `<${element.name}> is missing ${listed}. Use every required part, as in the component's full example.`,
            node: element.node,
          });
        },
        expression(expression) {
          if (isChildrenExpression(expression)) {
            for (const composition of open) {
              composition.opaque = true;
            }
          }
        },
      }),
    };
  },
  { primitives: "design-system/components" },
);
