import { nameOf, type Node, valueNode } from "./ast.ts";
import { jsx } from "./jsx.ts";
import { type Visitor } from "./ratchet.ts";
import {
  chained,
  type Child,
  type Prop,
  type Template,
  type TemplateElement,
  type ValuePart,
} from "./template.ts";

interface TemplateBodyServices {
  defineTemplateBodyVisitor: (markup: Visitor, script?: Visitor) => Visitor;
}

/** vue-eslint-parser keeps the template out of the script's tree and visits it only through this service. */
export function hasTemplateBody(
  services: unknown,
): services is TemplateBodyServices {
  return (
    typeof services === "object" &&
    services !== null &&
    "defineTemplateBodyVisitor" in services &&
    typeof services.defineTemplateBodyVisitor === "function"
  );
}

/** Vue reads `<base-button>` as the `BaseButton` the script imports, so a tag with a hyphen takes that name. */
function componentName(written: string) {
  return written.includes("-") && !written.includes(".")
    ? written
        .split("-")
        .map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`)
        .join("")
    : written;
}

function directiveName({ directive, key }: Node) {
  return directive && typeof key?.name === "object" ? nameOf(key.name) : null;
}

function isSpread(attribute: Node) {
  return (
    directiveName(attribute) === "bind" &&
    attribute.key?.argument?.type !== "VIdentifier"
  );
}

const PASSES_A_PROP = new Set(["bind", "model"]);

function textPart(literal: Node, source: string): ValuePart {
  const [start = 0, end = 0] = literal.range ?? [];
  const text = String(literal.value);
  const quoted = source[start] === '"' || source[start] === "'";
  const inner = quoted
    ? ([start + 1, end - 1] as const)
    : ([start, end] as const);
  return {
    kind: "text",
    node: literal,
    range: inner[1] - inner[0] === text.length ? inner : undefined,
    text,
  };
}

function propOf(attribute: Node, source: string): Prop | undefined {
  const held = valueNode(attribute);
  if (!attribute.directive) {
    const name = attribute.key?.rawName ?? null;
    return {
      isClass: name === "class",
      name,
      node: attribute,
      value: held ? [textPart(held, source)] : [],
    };
  }
  const bound = attribute.key?.argument;
  if (
    !PASSES_A_PROP.has(directiveName(attribute) ?? "") ||
    bound?.type !== "VIdentifier"
  ) {
    return undefined;
  }
  const name = bound.rawName ?? null;
  return {
    isClass: name === "class",
    name,
    node: attribute,
    value: held?.expression
      ? [{ kind: "expression", node: held.expression }]
      : [],
  };
}

function read(element: Node, source: string): TemplateElement {
  const attributes = element.startTag?.attributes ?? [];
  const props = attributes.flatMap(
    (attribute) => propOf(attribute, source) ?? [],
  );
  const name = componentName(element.rawName ?? "");
  return {
    children: () =>
      (element.children ?? []).map((child) => childOf(child, source)),
    classProps: props.filter((prop) => prop.isClass),
    name,
    node: element.startTag ?? element,
    props,
    root: name.split(".", 1)[0] ?? null,
    spread: attributes.some(isSpread),
  };
}

function childOf(node: Node, source: string): Child {
  switch (node.type) {
    case "VElement": {
      const element = read(node, source);
      return element.name === "component"
        ? { kind: "component" }
        : { element, kind: "element" };
    }
    case "VText": {
      return { kind: "text", text: String(node.value) };
    }
    case "VExpressionContainer": {
      return node.expression
        ? { expression: node.expression, kind: "expression" }
        : { kind: "other" };
    }
    default: {
      return { kind: "other" };
    }
  }
}

export function vue(services: TemplateBodyServices, source: string): Template {
  return {
    isClassProp: (node) =>
      jsx.isClassProp(node) ||
      (node.type === "VAttribute" && propOf(node, source)?.isClass === true),
    statements: (program) => program.body ?? [],
    visitor: (visit, script) => {
      const { element, elementExit, prop, slot } = visit;
      return services.defineTemplateBodyVisitor(
        chained(
          {
            ...(element && {
              VElement(node: Node) {
                element(read(node, source));
              },
            }),
            ...(elementExit && {
              "VElement:exit"(node: Node) {
                elementExit(read(node, source));
              },
            }),
          },
          prop
            ? {
                VAttribute(node: Node) {
                  const found = propOf(node, source);
                  if (found) {
                    prop(found);
                  }
                },
              }
            : {},
          slot
            ? {
                VElement(node: Node) {
                  if (node.rawName === "slot") {
                    slot();
                  }
                },
              }
            : {},
        ),
        jsx.visitor(visit, script),
      );
    },
  };
}
