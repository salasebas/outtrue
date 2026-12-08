import {
  propClassStrings,
  PLACEMENT_ROOTS,
  tokensOf,
  utilityOf,
} from "../lib/classes.ts";
import { importedFrom } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";

const LAYOUT_ROOTS = [
  ...PLACEMENT_ROOTS,
  "order",
  "self",
  "justify-self",
  "place-self",
  "col",
  "row",
  "z",
  "grow",
  "shrink",
].join("|");

const ARRANGEMENT =
  "(?:inline-)?(?:flex|grid)|flex-(?:row|col)(?:-reverse)?|flex-(?:no)?wrap(?:-reverse)?|(?:gap|gap-x|gap-y|items|justify|justify-items|content|place-items|place-content|grid-cols|grid-rows|grid-flow|auto-cols|auto-rows|space-x|space-y|aspect|translate|translate-x|translate-y|scroll-m[xytrblse]?)-.+";

const LAYOUT = new RegExp(
  `^(?:(?:${LAYOUT_ROOTS})-.+|flex-(?:1|auto|none|initial)|grow|shrink|absolute|relative|fixed|sticky|static|hidden|block|inline-block|(?:not-)?sr-only|(?:group|peer)(?:/.+)?|${ARRANGEMENT})$`,
);

export const layoutOnlyClassName = ratcheted<{
  allow?: string[];
  allowFor?: Record<string, string[]>;
  primitives: string[];
}>(
  {
    alias: { additionalProperties: { type: "string" }, type: "object" },
    allow: { items: { type: "string" }, type: "array" },
    allowFor: {
      additionalProperties: { items: { type: "string" }, type: "array" },
      type: "object",
    },
  },
  (
    file,
    { allow = [], allowFor = {}, primitives },
    report,
    { alias, template },
  ) => {
    const allowed = allow.map((pattern) => new RegExp(pattern));
    const allowedFor = new Map(
      Object.entries(allowFor).map(([name, patterns]) => [
        name,
        patterns.map((pattern) => new RegExp(pattern)),
      ]),
    );
    const { collect, sources } = importedFrom(primitives, file, alias);
    return template.visitor(
      {
        element(element) {
          const source = sources.get(element.root ?? "");
          if (!source) {
            return;
          }
          const permitted = [
            ...allowed,
            ...(allowedFor.get(element.name) ?? []),
          ];
          for (const classProp of element.classProps) {
            const restyles = propClassStrings(classProp)
              .flatMap(({ text }) => tokensOf(text))
              .filter((token) => {
                const utility = utilityOf(token);
                return !(
                  LAYOUT.test(utility) ||
                  permitted.some(
                    (pattern) => pattern.test(utility) || pattern.test(token),
                  )
                );
              });
            if (restyles.length === 0) {
              continue;
            }
            const listed = restyles.slice(0, 3).join(", ");
            const rest =
              restyles.length > 3 ? ` and ${restyles.length - 3} more` : "";
            const verb = restyles.length === 1 ? "restyles" : "restyle";
            report({
              message: `${classProp.name} on <${element.name}> can only place it or arrange its children: margin, size, position and flex or grid layout. ${listed}${rest} ${verb} the component. Use a prop, or add a variant in ${source}.`,
              node: classProp.node,
            });
          }
        },
      },
      { ImportDeclaration: collect },
    );
  },
  { primitives: "design-system/components" },
);
