import { nameOf, type Node } from "./ast.ts";
import {
  chained,
  type Child,
  isChildren,
  type Prop,
  tagName,
  tagRoot,
  type Template,
  type TemplateElement,
  type ValuePart,
} from "./template.ts";

export function isSvelte(services: unknown) {
  return (
    typeof services === "object" &&
    services !== null &&
    "isSvelte" in services &&
    services.isSvelte === true
  );
}

function partOf(node: Node): ValuePart[] {
  if (node.type === "SvelteLiteral" && typeof node.value === "string") {
    const [start, end] = node.range ?? [];
    const untouched =
      start !== undefined &&
      end !== undefined &&
      end - start === node.value.length;
    return [
      {
        kind: "text",
        node,
        range: untouched ? [start, end] : undefined,
        text: node.value,
      },
    ];
  }
  return node.expression ? [{ kind: "expression", node: node.expression }] : [];
}

function directiveProp(directive: Node): Prop | undefined {
  const named =
    typeof directive.key?.name === "object" ? directive.key.name : undefined;
  const text = nameOf(named);
  if (!named || text === null) {
    return undefined;
  }
  switch (directive.kind) {
    case "Binding": {
      return {
        isClass: false,
        name: text,
        node: directive,
        value: directive.expression
          ? [{ kind: "expression", node: directive.expression }]
          : [],
      };
    }
    case "Class": {
      return {
        isClass: true,
        name: `class:${text}`,
        node: directive,
        value: [{ kind: "text", node: named, range: undefined, text }],
      };
    }
    default: {
      return undefined;
    }
  }
}

function propOf(attribute: Node): Prop | undefined {
  const name = nameOf(attribute.key);
  const { value } = attribute;
  switch (attribute.type) {
    case "SvelteAttribute": {
      return {
        isClass: name === "class",
        name,
        node: attribute,
        value: Array.isArray(value) ? value.flatMap(partOf) : [],
      };
    }
    case "SvelteShorthandAttribute": {
      return {
        isClass: name === "class",
        name,
        node: attribute,
        value:
          typeof value === "object" && value !== null && "type" in value
            ? [{ kind: "expression", node: value }]
            : [],
      };
    }
    case "SvelteDirective": {
      return directiveProp(attribute);
    }
    default: {
      return undefined;
    }
  }
}

function renderedOf(tag: Node) {
  const call =
    tag.expression?.type === "ChainExpression"
      ? tag.expression.expression
      : tag.expression;
  return call?.callee;
}

function childOf(node: Node): Child {
  switch (node.type) {
    case "SvelteElement": {
      const element = read(node);
      if (element?.name === "svelte:component") {
        return { kind: "component" };
      }
      return element ? { element, kind: "element" } : { kind: "other" };
    }
    case "SvelteText": {
      return { kind: "text", text: String(node.value) };
    }
    case "SvelteMustacheTag": {
      return node.expression
        ? { expression: node.expression, kind: "expression" }
        : { kind: "other" };
    }
    case "SvelteRenderTag": {
      const rendered = renderedOf(node);
      return rendered
        ? { expression: rendered, kind: "expression" }
        : { kind: "other" };
    }
    default: {
      return { kind: "other" };
    }
  }
}

function read(element: Node): TemplateElement | undefined {
  const opening = element.startTag;
  if (!opening) {
    return undefined;
  }
  const tag = typeof element.name === "object" ? element.name : undefined;
  const attributes = opening.attributes ?? [];
  const props = attributes.flatMap((attribute) => propOf(attribute) ?? []);
  return {
    children: () => (element.children ?? []).map(childOf),
    classProps: props.filter((prop) => prop.isClass),
    name: tagName(tag),
    node: opening,
    props,
    root: tagRoot(tag),
    spread: attributes.some(
      (attribute) => attribute.type === "SvelteSpreadAttribute",
    ),
  };
}

export const svelte: Template = {
  isClassProp: (node) =>
    node.type === "SvelteAttribute" && nameOf(node.key) === "class",
  statements: (program) =>
    (program.body ?? []).flatMap((node) =>
      node.type === "SvelteScriptElement" ? (node.body ?? []) : [],
    ),
  visitor: ({ element, elementExit, prop, slot }, script = {}) => {
    const visitProp =
      prop &&
      ((node: Node) => {
        const found = propOf(node);
        if (found) {
          prop(found);
        }
      });
    return chained(
      script,
      {
        ...(element && {
          SvelteElement(node: Node) {
            const found = read(node);
            if (found) {
              element(found);
            }
          },
        }),
        ...(elementExit && {
          "SvelteElement:exit"(node: Node) {
            const found = read(node);
            if (found) {
              elementExit(found);
            }
          },
        }),
      },
      visitProp
        ? {
            SvelteAttribute: visitProp,
            SvelteDirective: visitProp,
            SvelteShorthandAttribute: visitProp,
          }
        : {},
      slot
        ? {
            SvelteElement(node: Node) {
              if (read(node)?.name === "slot") {
                slot();
              }
            },
            SvelteMustacheTag(node: Node) {
              if (isChildren(node.expression)) {
                slot();
              }
            },
            SvelteRenderTag(node: Node) {
              if (isChildren(renderedOf(node))) {
                slot();
              }
            },
            SvelteShorthandAttribute(node: Node) {
              if (isChildren(node.key)) {
                slot();
              }
            },
          }
        : {},
    );
  },
};
