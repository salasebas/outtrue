import {
  cookedOf,
  declarationsOf,
  innerRange,
  nameOf,
  type Node,
  valueNode,
} from "./ast.ts";
import { type Fixer, type Visitor } from "./ratchet.ts";
import { type Prop, type Template, type ValuePart } from "./template.ts";

export interface ClassString {
  node: Node;
  /** Where the text sits in the file, when a fix can write there. */
  range: readonly [number, number] | undefined;
  text: string;
}

function lock(strings: ClassString[]): ClassString[] {
  return strings.map((string) => ({ ...string, range: undefined }));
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

export function moduleConstants(statements: Node[]) {
  const constants = new Map<string, Node>();
  for (const declaration of declarationsOf(statements)) {
    for (const { id, init } of declaration?.declarations ?? []) {
      const name = nameOf(id);
      if (name && init && CONSTANT_TYPES.has(init.type)) {
        constants.set(name, init);
      }
    }
  }
  return constants;
}

export function classStrings(
  node: Node | null | undefined,
  constants?: Map<string, Node>,
  calls = true,
): ClassString[] {
  const each = (child: Node | null | undefined) =>
    classStrings(child, constants, calls);
  if (!node) {
    return [];
  }
  switch (node.type) {
    case "Literal": {
      return typeof node.value === "string"
        ? [{ node, range: innerRange(node, node.value), text: node.value }]
        : [];
    }
    case "TemplateLiteral": {
      return [
        ...(node.quasis ?? []).flatMap((quasi) => {
          const cooked = cookedOf(quasi);
          return cooked
            ? [{ node: quasi, range: undefined, text: cooked }]
            : [];
        }),
        ...(node.expressions ?? []).flatMap(each),
      ];
    }
    case "TSAsExpression":
    case "TSSatisfiesExpression": {
      return each(node.expression);
    }
    case "CallExpression": {
      return calls ? (node.arguments ?? []).flatMap(each) : [];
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
      return (node.properties ?? []).flatMap((property) =>
        lock(each(property.key)).concat(each(valueNode(property))),
      );
    }
    case "MemberExpression": {
      return each(node.object);
    }
    case "Identifier": {
      const name = nameOf(node) ?? "";
      const constant = constants?.get(name);
      constants?.delete(name);
      return lock(classStrings(constant, constants, false));
    }
    default: {
      return [];
    }
  }
}

function continuesClass(neighbour: ValuePart | undefined, edge: RegExp) {
  return (
    neighbour !== undefined &&
    (neighbour.kind === "expression" || edge.test(neighbour.text))
  );
}

/** A value that mixes text and code can split one class between them, as in `mt-{size}`. Only the classes written whole are returned. */
function wholeClassStrings(
  value: readonly ValuePart[],
  constants?: Map<string, Node>,
): ClassString[] {
  return value.flatMap((part, index) => {
    const before = value[index - 1];
    const after = value[index + 1];
    if (part.kind === "expression") {
      return continuesClass(before, /\S$/) || continuesClass(after, /^\S/)
        ? []
        : lock(classStrings(part.node, constants));
    }
    const started = before ? part.text.replace(/^\S+/, "") : part.text;
    const text = after ? started.replace(/\S+$/, "") : started;
    return [{ node: part.node, range: undefined, text }];
  });
}

export function propClassStrings(
  { value }: Prop,
  constants?: Map<string, Node>,
): ClassString[] {
  if (value.length > 1) {
    return wholeClassStrings(value, constants);
  }
  return value.flatMap((part) =>
    part.kind === "text"
      ? [{ node: part.node, range: part.range, text: part.text }]
      : classStrings(part.node, constants),
  );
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
  { range: inner, text }: ClassString,
  edits: Record<string, string>,
) {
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

export function classSites(
  template: Template,
  functions: string[],
  inspect: (strings: ClassString[], prop: Prop | undefined) => void,
): Visitor {
  const classFunctions = new Set(functions);
  let constants = new Map<string, Node>();
  const isClassCall = (node: Node | undefined) =>
    node?.type === "CallExpression" &&
    classFunctions.has(nameOf(node.callee) ?? "");
  return template.visitor(
    {
      prop(prop) {
        if (prop.isClass) {
          inspect(propClassStrings(prop, constants), prop);
        }
      },
    },
    {
      CallExpression(node: Node) {
        if (!isClassCall(node)) {
          return;
        }
        let current = node.parent;
        while (current) {
          if (template.isClassProp(current) || isClassCall(current)) {
            return;
          }
          current = current.parent;
        }
        inspect(classStrings(node, constants), undefined);
      },
      Program(program: Node) {
        constants = moduleConstants(template.statements(program));
      },
    },
  );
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
