import {
  CLASS_ATTRIBUTES,
  cookedOf,
  declarationsOf,
  innerRange,
  isClassAttribute,
  nameOf,
  type Node,
  valueNode,
} from "./ast.ts";
import { type Fixer, type Visitor } from "./ratchet.ts";

export interface ClassString {
  locked?: boolean;
  node: Node;
  text: string;
}

function lock(strings: ClassString[]): ClassString[] {
  return strings.map((string) => ({ ...string, locked: true }));
}

export const CLASS_FUNCTIONS = ["cn", "cva", "clsx", "twMerge"];

export const PLACEMENT_ROOTS = [
  "w",
  "h",
  "size",
  "min-w",
  "max-w",
  "min-h",
  "max-h",
  "basis",
  "m",
  "mx",
  "my",
  "mt",
  "mr",
  "mb",
  "ml",
  "ms",
  "me",
  "inset",
  "inset-x",
  "inset-y",
  "top",
  "right",
  "bottom",
  "left",
  "start",
  "end",
];

export const CONSTANT_TYPES = new Set([
  "ArrayExpression",
  "Literal",
  "ObjectExpression",
  "TemplateLiteral",
  "TSAsExpression",
  "TSSatisfiesExpression",
]);

export function moduleConstants(program: Node) {
  const constants = new Map<string, Node>();
  for (const declaration of declarationsOf(program)) {
    for (const { id, init } of declaration?.declarations ?? []) {
      const name = nameOf(id);
      if (name && init && CONSTANT_TYPES.has(init.type)) {
        constants.set(name, init);
      }
    }
  }
  return constants;
}

const VARIANT_CONFIG_KEYS = new Set([
  "base",
  "compoundSlots",
  "compoundVariants",
  "slots",
  "variants",
]);

function keyOf(property: Node) {
  return property.computed ? "" : (nameOf(property.key) ?? "");
}

function isVariantConfig(object: Node) {
  return (object.properties ?? []).some((property) =>
    VARIANT_CONFIG_KEYS.has(keyOf(property)),
  );
}

type Reading = "class" | "lookup" | "constant";

export function classStrings(
  node: Node | null | undefined,
  constants?: Map<string, Node>,
  reading: Reading = "class",
): ClassString[] {
  const each = (child: Node | null | undefined) =>
    classStrings(child, constants, reading);
  const lookup = reading === "constant" ? "constant" : "lookup";
  if (!node) {
    return [];
  }
  switch (node.type) {
    case "Literal": {
      return typeof node.value === "string" ? [{ node, text: node.value }] : [];
    }
    case "TemplateLiteral": {
      return [
        ...(node.quasis ?? []).flatMap((quasi) => {
          const cooked = cookedOf(quasi);
          return cooked ? [{ node: quasi, text: cooked }] : [];
        }),
        ...(node.expressions ?? []).flatMap(each),
      ];
    }
    case "JSXExpressionContainer":
    case "TSAsExpression":
    case "TSSatisfiesExpression": {
      return each(node.expression);
    }
    case "CallExpression": {
      return reading === "constant"
        ? []
        : (node.arguments ?? []).flatMap((argument) =>
            classStrings(argument, constants),
          );
    }
    case "ConditionalExpression": {
      return [...each(node.consequent), ...each(node.alternate)];
    }
    case "LogicalExpression": {
      return [...each(node.left), ...each(node.right)];
    }
    case "ArrayExpression": {
      return (node.elements ?? []).flatMap(each);
    }
    case "ObjectExpression": {
      const properties = node.properties ?? [];
      if (reading === "class" && !isVariantConfig(node)) {
        return properties.flatMap((property) =>
          CLASS_ATTRIBUTES.has(keyOf(property))
            ? each(valueNode(property))
            : lock(each(property.key)),
        );
      }
      return properties.flatMap((property) =>
        lock(each(property.key)).concat(
          classStrings(valueNode(property), constants, lookup),
        ),
      );
    }
    case "MemberExpression": {
      return classStrings(node.object, constants, lookup);
    }
    case "Identifier": {
      const name = nameOf(node) ?? "";
      const constant = constants?.get(name);
      constants?.delete(name);
      return lock(classStrings(constant, constants, "constant"));
    }
    default: {
      return [];
    }
  }
}

export function variantsOf(token: string) {
  const variants: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < token.length; index++) {
    const character = token[index];
    if (character === "[" || character === "(") {
      depth++;
    } else if (character === "]" || character === ")") {
      depth--;
    } else if (character === ":" && depth === 0) {
      variants.push(token.slice(start, index));
      start = index + 1;
    }
  }
  return variants;
}

function variantEnd(token: string) {
  return variantsOf(token).reduce(
    (end, variant) => end + variant.length + 1,
    0,
  );
}

export function variantOf(token: string) {
  return token.slice(0, variantEnd(token));
}

export function utilityOf(token: string) {
  return token
    .slice(variantEnd(token))
    .replace(/^!/, "")
    .replace(/!$/, "")
    .replace(/^-/, "");
}

export function tokensOf(text: string) {
  return text.split(/\s+/).filter(Boolean);
}

export function tokenFix(
  { locked, node, text }: ClassString,
  edits: Record<string, string>,
) {
  const inner = locked ? undefined : innerRange(node, text);
  const found = [...text.matchAll(/\S+/g)].filter(([token]) =>
    Object.hasOwn(edits, token),
  );
  const [first] = found;
  const last = found.at(-1);

  if (
    !(inner && first && last) ||
    found.length !== Object.keys(edits).length ||
    new Set(found.map(([token]) => token)).size !== found.length
  ) {
    return undefined;
  }

  const from = first.index;
  const to = last.index + last[0].length;
  const replaced = text
    .slice(from, to)
    .replaceAll(/(\s*)(\S+)/g, (kept: string, space: string, token: string) => {
      const edit = edits[token];
      if (edit === undefined) {
        return kept;
      }
      return edit && `${space}${edit}`;
    })
    .trimStart();

  return (fixer: Fixer) =>
    fixer.replaceTextRange([inner[0] + from, inner[0] + to], replaced);
}

export function classAttribute(opening: Node) {
  return (opening.attributes ?? []).find(isClassAttribute);
}

export function classSites(
  functions: string[],
  inspect: (strings: ClassString[], attribute: Node | undefined) => void,
): Visitor {
  const classFunctions = new Set(functions);
  let constants = new Map<string, Node>();
  const isClassCall = (node: Node | undefined) =>
    node?.type === "CallExpression" &&
    classFunctions.has(nameOf(node.callee) ?? "");
  return {
    CallExpression(node: Node) {
      if (!isClassCall(node)) {
        return;
      }
      let current = node.parent;
      while (current) {
        if (isClassAttribute(current) || isClassCall(current)) {
          return;
        }
        current = current.parent;
      }
      inspect(classStrings(node, constants), undefined);
    },
    JSXAttribute(node: Node) {
      if (isClassAttribute(node)) {
        inspect(classStrings(valueNode(node), constants), node);
      }
    },
    Program(program: Node) {
      constants = moduleConstants(program);
    },
  };
}

export const COLOR_ROOTS = [
  "text",
  "bg",
  "border",
  "border-[xytrblse]",
  "ring",
  "ring-offset",
  "inset-ring",
  "outline",
  "fill",
  "stroke",
  "divide",
  "decoration",
  "shadow",
  "inset-shadow",
  "from",
  "via",
  "to",
  "placeholder",
  "caret",
  "accent",
].join("|");

export const PALETTE = [
  "slate",
  "gray",
  "zinc",
  "neutral",
  "stone",
  "red",
  "orange",
  "amber",
  "yellow",
  "lime",
  "green",
  "emerald",
  "teal",
  "cyan",
  "sky",
  "blue",
  "indigo",
  "violet",
  "purple",
  "fuchsia",
  "pink",
  "rose",
];
