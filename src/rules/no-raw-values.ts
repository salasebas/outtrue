import { type Node, valueNode } from "../lib/ast.ts";
import {
  CLASS_FUNCTIONS,
  classSites,
  PLACEMENT_ROOTS,
  tokenFix,
  tokensOf,
  utilityOf,
  variantOf,
} from "../lib/classes.ts";
import { ratcheted } from "../lib/ratchet.ts";

const COLOR =
  /^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\(.+\))$/i;

const NUMBER_SIGN = /^#\d+$/;

const COLOR_ATTRIBUTES = new Set([
  "color",
  "fill",
  "flood-color",
  "floodColor",
  "lighting-color",
  "lightingColor",
  "stop-color",
  "stopColor",
  "stroke",
]);

const REFERENCE_ATTRIBUTES = new Set([
  "action",
  "aria-activedescendant",
  "aria-controls",
  "aria-describedby",
  "aria-details",
  "aria-errormessage",
  "aria-flowto",
  "aria-labelledby",
  "aria-owns",
  "content",
  "form",
  "formAction",
  "headers",
  "href",
  "htmlFor",
  "id",
  "itemID",
  "itemRef",
  "key",
  "list",
  "name",
  "poster",
  "src",
  "to",
  "xlinkHref",
]);

const LENGTH = /^(-?\d*\.?\d+)(px|rem)$/;

const COLOR_INSIDE =
  /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])|(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/i;

const NOT_CSS = /url\([^)]*\)|'[^']*'|"[^"]*"/g;

const ARBITRARY = /^([a-z][a-z\d-]*)-\[(.+)\](\/.+)?$/;

const ARBITRARY_PROPERTY = /^\[[a-z][a-z-]*:(.+)\]$/;

const SPACING_ROOTS = new Set([
  ...PLACEMENT_ROOTS,
  "p",
  "px",
  "py",
  "pt",
  "pr",
  "pb",
  "pl",
  "ps",
  "pe",
  "gap",
  "gap-x",
  "gap-y",
  "space-x",
  "space-y",
  "translate-x",
  "translate-y",
  "indent",
]);

const WIDTH_ROOTS = new Set([
  "ring",
  "inset-ring",
  "ring-offset",
  "border",
  "border-x",
  "border-y",
  "border-t",
  "border-r",
  "border-b",
  "border-l",
  "border-s",
  "border-e",
  "outline",
  "outline-offset",
  "divide-x",
  "divide-y",
  "decoration",
  "underline-offset",
]);

function stepOf(root: string, pixels: number, unit: string, spacing: number) {
  if (WIDTH_ROOTS.has(root)) {
    return unit === "px" && Number.isInteger(pixels) && pixels >= 0
      ? { name: String(pixels), scale: "" }
      : null;
  }
  const step = pixels / spacing;
  return SPACING_ROOTS.has(root) && step >= 0 && Number.isInteger(step * 4)
    ? {
        name: pixels === 1 ? "px" : String(step),
        scale: " on the spacing scale",
      }
    : null;
}

function rawValue(
  token: string,
  spacing: number,
): { message: string; replacement?: string } | null {
  const utility = utilityOf(token);
  const property = ARBITRARY_PROPERTY.exec(utility)?.[1];
  const match = ARBITRARY.exec(utility);
  if (!(match || property)) {
    return null;
  }
  const [, root = "", value = property ?? ""] = match ?? [];
  if (value.includes("var(") || value.startsWith("--") || root === "content") {
    return null;
  }
  const css = value.replaceAll(NOT_CSS, "");
  if (COLOR.test(css) || COLOR_INSIDE.test(css)) {
    return {
      message: `${token} hardcodes a color. Use a color token, or add one to the theme.`,
    };
  }
  const length = property ? null : LENGTH.exec(value);
  if (!length) {
    return null;
  }
  const [, amount = "", unit = ""] = length;
  const step = stepOf(
    root,
    Number(amount) * (unit === "rem" ? 16 : 1),
    unit,
    spacing,
  );
  if (step) {
    const variant = variantOf(token);
    const replacement = `${variant}${token.slice(variant.length).replace(`[${value}]`, step.name)}`;
    return {
      message: `${token} hardcodes a length. ${value} is ${replacement}${step.scale}.`,
      replacement,
    };
  }
  return {
    message: `${token} hardcodes a length. Use a step from the scale, or add a token to the theme.`,
  };
}

const TEXT_ATTRIBUTES = [
  "alt",
  "aria-description",
  "aria-label",
  "defaultValue",
  "label",
  "placeholder",
  "title",
  "value",
];

export const noRawValues = ratcheted<{
  functions?: string[];
  spacing?: number;
  text?: string[];
}>(
  {
    functions: { items: { type: "string" }, type: "array" },
    spacing: { type: "number" },
    text: { items: { type: "string" }, type: "array" },
  },
  (
    _file,
    {
      functions = CLASS_FUNCTIONS,
      spacing = 4,
      text: textAttributes = TEXT_ATTRIBUTES,
    },
    report,
    { template },
  ) => {
    const sites = classSites(template, functions, (strings) => {
      for (const string of strings) {
        for (const token of tokensOf(string.text)) {
          const found = rawValue(token, spacing);
          if (found) {
            report({
              fix: found.replacement
                ? tokenFix(string, { [token]: found.replacement })
                : undefined,
              message: found.message,
              node: string.node,
            });
          }
        }
      }
    });
    const reportColor = (text: string, node: Node, paints = true) => {
      if (COLOR.test(text) && (paints || !NUMBER_SIGN.test(text))) {
        report({
          message: `${text} is a hardcoded color. Use a color token: a class, currentColor or a CSS variable.`,
          node,
        });
      }
    };
    return {
      ...sites,
      ...template.visitor({
        element({ props }) {
          for (const { isClass, name, value } of props) {
            if (
              name === null ||
              isClass ||
              REFERENCE_ATTRIBUTES.has(name) ||
              textAttributes.includes(name)
            ) {
              continue;
            }
            if (value?.kind === "text") {
              reportColor(value.text, value.node, COLOR_ATTRIBUTES.has(name));
            }
            if (
              name === "style" &&
              value?.kind === "expression" &&
              value.node.type === "ObjectExpression"
            ) {
              for (const property of value.node.properties ?? []) {
                const held = valueNode(property);
                if (
                  held?.type === "Literal" &&
                  typeof held.value === "string"
                ) {
                  reportColor(held.value, held);
                }
              }
            }
          }
        },
      }),
    };
  },
);
