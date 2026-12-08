import {
  CLASS_FUNCTIONS,
  classSites,
  COLOR_ROOTS,
  PALETTE,
  tokenFix,
  tokensOf,
  utilityOf,
  variantOf,
} from "../lib/classes.ts";
import { isUnder } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";

const MODIFIED = /^([^/]*)(.*)$/;

export const semanticTokensOnly = ratcheted<{
  functions?: string[];
  primitives: string[];
  scales?: string[];
  suggest?: Record<string, string>;
}>(
  {
    functions: { items: { type: "string" }, type: "array" },
    scales: { items: { type: "string" }, type: "array" },
    suggest: { additionalProperties: { type: "string" }, type: "object" },
  },
  (
    file,
    { functions = CLASS_FUNCTIONS, primitives, scales = PALETTE, suggest = {} },
    report,
    _project,
    scopes,
  ): Visitor => {
    if (isUnder(file, primitives)) {
      return {};
    }
    const raw = new RegExp(
      `^(?:${COLOR_ROOTS})-(?:${scales.join("|")})-\\d{1,4}(?:/.+)?$`,
    );
    return classSites(functions, scopes, (strings) => {
      for (const string of strings) {
        const { node } = string;
        for (const token of tokensOf(string.text)) {
          const utility = utilityOf(token);
          if (!raw.test(utility)) {
            continue;
          }
          const [, name = "", modifier = ""] = MODIFIED.exec(utility) ?? [];
          const replacement = suggest[name];
          const variant = variantOf(token);
          report({
            fix:
              replacement && token === `${variant}${utility}`
                ? tokenFix(string, {
                    [token]: `${variant}${replacement}${modifier}`,
                  })
                : undefined,
            message: replacement
              ? `${token} uses a raw token. Use the variable, ${variant}${replacement}.`
              : `${token} uses a raw token, which says nothing about when to use it. Use the semantic variable for this role, or add one.`,
            node,
          });
        }
      }
    });
  },
  { primitives: "design-system" },
);
