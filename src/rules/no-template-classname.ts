import { CLASS_FUNCTIONS, classSites } from "../lib/classes.ts";
import { ratcheted } from "../lib/ratchet.ts";
import { wholeValue } from "../lib/template.ts";

export const noTemplateClassname = ratcheted<{
  compose?: string;
  functions?: string[];
}>(
  {
    compose: { type: "string" },
    functions: { items: { type: "string" }, type: "array" },
  },
  (
    _file,
    { compose = "cn", functions = CLASS_FUNCTIONS },
    report,
    { template },
  ) =>
    classSites(template, functions, (_strings, prop) => {
      const value = prop && wholeValue(prop);
      if (
        prop &&
        value?.kind === "expression" &&
        value.node.type === "TemplateLiteral" &&
        (value.node.expressions ?? []).length > 0
      ) {
        report({
          message: `${prop.name} is built with a template literal. Compose classes with ${compose}().`,
          node: prop.node,
        });
      }
    }),
);
