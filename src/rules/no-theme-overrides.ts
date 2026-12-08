import {
  CLASS_FUNCTIONS,
  classSites,
  COLOR_ROOTS,
  PALETTE,
  tokensOf,
  utilityOf,
  variantsOf,
} from "../lib/classes.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const ROOTS = COLOR_ROOTS.split("|")
  .toSorted((a, b) => b.length - a.length)
  .join("|");

const COLOR_UTILITY = new RegExp(`^(${ROOTS})-(.+)$`);

const ARBITRARY_COLOR =
  /^\[(?:color:|#|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\()/;

const SIDE = "left|right|top|bottom|center";

const NOT_A_COLOR = new RegExp(
  `^(?:${[
    String.raw`\d[\d./%]*`,
    String.raw`\(.+\)`,
    "[2-9]?x[sl]|xs|sm|md|lg|base|px",
    "none|hidden|inner|inset|auto|clone|slice",
    "[xytrblse]",
    String.raw`[xy]-(?:\d.*|px|reverse)`,
    String.raw`offset-\d.*`,
    "(?:spacing|opacity)-.+",
    `${SIDE}|(?:${SIDE})-(?:${SIDE})`,
    "justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip",
    "solid|dashed|dotted|double|wavy|collapse|separate|from-font",
    "shadow-(?:none|[2-9]?x[sl]|xs|sm|md|lg)",
    "cover|contain|fixed|local|scroll|no-repeat|repeat(?:-.+)?",
    "(?:clip|origin|blend|size|position)-.+",
    "(?:linear|radial|conic|gradient)(?:-.+)?",
  ].join("|")})$`,
);

const SIDED = /^[xytrblse]-(.+)$/;

const SHADOW = /^(?:inset-)?shadow$/;

const NAMED_COLOR = new RegExp(
  `^(?:(?:${PALETTE.join("|")})-\\d{2,3}|black|white|transparent|current|inherit)$`,
);

function isColor(root: string, value: string, sizes: string[]) {
  if (value.startsWith("[")) {
    return ARBITRARY_COLOR.test(value);
  }
  const plain = value.replace(/\/[^/]+$/, "");
  const unsided = SIDED.exec(plain)?.[1] ?? plain;
  if (
    NOT_A_COLOR.test(plain) ||
    sizes.includes(plain) ||
    sizes.includes(unsided)
  ) {
    return false;
  }
  return !SHADOW.test(root) || plain !== value || NAMED_COLOR.test(plain);
}

export const noThemeOverrides = ratcheted<{
  functions?: string[];
  primitives: string[];
  sizes?: string[];
  variants?: string[];
}>(
  {
    functions: { items: { type: "string" }, type: "array" },
    sizes: { items: { type: "string" }, type: "array" },
    variants: { items: { type: "string" }, type: "array" },
  },
  (
    file,
    {
      functions = CLASS_FUNCTIONS,
      primitives,
      sizes = ["hairline", "thin", "thick"],
      variants = ["dark"],
    },
    report,
    _project,
    scopes,
  ): Visitor => {
    if (isUnder(file, primitives)) {
      return {};
    }
    return classSites(functions, scopes, (strings) => {
      for (const { node, text } of strings) {
        for (const token of tokensOf(text)) {
          const theme = variantsOf(token).find((variant) =>
            variants.includes(variant),
          );
          const [, root = "", value] =
            COLOR_UTILITY.exec(utilityOf(token)) ?? [];
          if (theme && value && isColor(root, value, sizes)) {
            report({
              message: `${token} sets a color for the ${theme} theme at the call site. Use a token that changes with the theme, or add one.`,
              node,
            });
          }
        }
      }
    });
  },
  { primitives: "design-system" },
);
