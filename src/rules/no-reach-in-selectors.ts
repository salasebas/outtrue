import { propClassStrings, tokensOf, variantsOf } from "../lib/classes.ts";
import { importedFrom } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const NESTED = /\[[^[\]]*\]|\([^()]*\)/g;

const COMBINATOR = /[_>+~]/;

function flattened(selector: string): string {
  const flat = selector.replaceAll(NESTED, "");
  return flat === selector ? flat : flattened(flat);
}

function reachesIn(variant: string) {
  if (variant === "*" || variant === "**") {
    return true;
  }
  if (!(variant.startsWith("[") && variant.endsWith("]"))) {
    return false;
  }
  const selector = variant.slice(1, -1);
  return (
    selector.includes("&") &&
    COMBINATOR.test(flattened(selector).replaceAll(/\\./g, ""))
  );
}

export const noReachInSelectors = ratcheted<{
  primitives: string[];
}>(
  {
    alias: { additionalProperties: { type: "string" }, type: "object" },
  },
  (file, { primitives }, report, { alias, template }) => {
    const { collect, sources } = importedFrom(primitives, file, alias);
    return template.visitor(
      {
        element(element) {
          const source = sources.get(element.root ?? "");
          if (!source) {
            return;
          }
          const strings = element.classProps.flatMap((prop) =>
            propClassStrings(prop),
          );
          for (const { node: origin, text } of strings) {
            for (const token of tokensOf(text)) {
              if (variantsOf(token).some(reachesIn)) {
                report({
                  message: `${token} on <${element.name}> styles the inside of the component from outside. Add a prop or a variant in ${source}.`,
                  node: origin,
                });
              }
            }
          }
        },
      },
      { ImportDeclaration: collect },
    );
  },
  { primitives: "design-system/components" },
);
