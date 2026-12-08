import {
  CLASS_ATTRIBUTES,
  innerRange,
  nameOf,
  type Node,
  valueNode,
} from "./ast.ts";
import {
  chained,
  type Child,
  type Prop,
  type Template,
  type TemplateElement,
  tagName,
  tagRoot,
  type ValuePart,
} from "./template.ts";

function attributeName(node: Node) {
  return typeof node.name === "object" ? nameOf(node.name) : null;
}

function isClassProp(node: Node) {
  return (
    node.type === "JSXAttribute" &&
    CLASS_ATTRIBUTES.has(attributeName(node) ?? "")
  );
}

function valueOf(attribute: Node): ValuePart[] {
  const held = valueNode(attribute);
  if (held?.type === "Literal" && typeof held.value === "string") {
    return [
      {
        kind: "text",
        node: held,
        range: innerRange(held, held.value),
        text: held.value,
      },
    ];
  }
  const expression =
    held?.type === "JSXExpressionContainer" ? held.expression : held;
  return expression ? [{ kind: "expression", node: expression }] : [];
}

function propOf(attribute: Node): Prop {
  return {
    isClass: isClassProp(attribute),
    name: attributeName(attribute),
    node: attribute,
    value: valueOf(attribute),
  };
}

function childOf(node: Node): Child {
  const element = node.type === "JSXElement" ? readElement(node) : undefined;
  if (element) {
    return { element, kind: "element" };
  }
  if (node.type === "JSXExpressionContainer" && node.expression) {
    return { expression: node.expression, kind: "expression" };
  }
  if (node.type === "JSXText") {
    return { kind: "text", text: String(node.value) };
  }
  return { kind: "other" };
}

function read(element: Node, opening: Node): TemplateElement {
  const tag = typeof opening.name === "object" ? opening.name : undefined;
  const attributes = opening.attributes ?? [];
  const props = attributes
    .filter((attribute) => attribute.type === "JSXAttribute")
    .map(propOf);
  return {
    children: () => (element.children ?? []).map(childOf),
    classProps: props.filter((prop) => prop.isClass),
    name: tagName(tag),
    node: opening,
    props,
    root: tagRoot(tag),
    spread: attributes.some(
      (attribute) => attribute.type === "JSXSpreadAttribute",
    ),
  };
}

function readElement(node: Node | undefined) {
  return node?.openingElement && read(node, node.openingElement);
}

export const jsx: Template = {
  isClassProp,
  statements: (program) => program.body ?? [],
  visitor: ({ element, elementExit, expression, prop }, script = {}) =>
    chained(script, {
      ...(element && {
        JSXElement(node: Node) {
          const found = readElement(node);
          if (found) {
            element(found);
          }
        },
      }),
      ...(elementExit && {
        "JSXElement:exit"(node: Node) {
          const found = readElement(node);
          if (found) {
            elementExit(found);
          }
        },
      }),
      ...(expression && {
        JSXExpressionContainer(node: Node) {
          if (node.expression) {
            expression(node.expression);
          }
        },
      }),
      ...(prop && {
        JSXAttribute(node: Node) {
          prop(propOf(node));
        },
      }),
    }),
};
