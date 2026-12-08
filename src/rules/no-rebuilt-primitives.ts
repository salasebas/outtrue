import { propClassStrings, tokensOf, utilityOf } from "../lib/classes.ts";
import { isUnder, primitivesByName } from "../lib/paths.ts";
import { ratcheted, type Visitor } from "../lib/ratchet.ts";
import { textProp } from "../lib/template.ts";

const ELEMENTS: Record<string, string> = {
  button: "Button",
  input: "Input",
  "input[type=checkbox]": "Checkbox",
  "input[type=radio]": "Radio",
  "input[type=range]": "Slider",
  textarea: "Textarea",
};

const TEXT_INPUTS = new Set([
  "date",
  "datetime-local",
  "email",
  "month",
  "number",
  "password",
  "search",
  "tel",
  "text",
  "time",
  "url",
  "week",
]);

const OVERLAY = "Dialog";

export const noRebuiltPrimitives = ratcheted<{
  elements?: Record<string, string>;
  overlay?: string;
  primitives: string[];
}>(
  {
    elements: { additionalProperties: { type: "string" }, type: "object" },
    overlay: { type: "string" },
  },
  (
    file,
    { elements, overlay, primitives },
    report,
    { root: cwd, template },
  ): Visitor => {
    if (isUnder(file, primitives)) {
      return {};
    }
    const existing = primitivesByName(cwd, primitives);
    const exists = (component: string) => existing.has(component.toLowerCase());
    const replacements =
      elements ??
      Object.fromEntries(
        Object.entries(ELEMENTS).filter(([, component]) => exists(component)),
      );
    const layer = overlay ?? (exists(OVERLAY) ? OVERLAY : "");
    return template.visitor({
      element(element) {
        const { classProps, name, node, props, root } = element;
        const tag = name === root ? name : null;
        if (!tag || tag !== tag.toLowerCase()) {
          return;
        }
        const hidden =
          tag === "input" && props.some((prop) => prop.name === "hidden");
        const type = hidden ? "hidden" : textProp(element, "type");
        const typed =
          type === null ? undefined : replacements[`${tag}[type=${type}]`];
        const untyped =
          !elements &&
          tag === "input" &&
          type !== null &&
          !TEXT_INPUTS.has(type)
            ? undefined
            : replacements[tag];
        const replacement = typed ?? untyped;
        if (replacement) {
          report({
            message: `<${tag}> rebuilds a primitive the design system already has. Use ${replacement}.`,
            node,
          });
        }
        if (!layer || tag === "output") {
          return;
        }
        const held = classProps.map((prop) => ({
          prop,
          utilities: new Set(
            propClassStrings(prop).flatMap(({ text }) =>
              tokensOf(text).map(utilityOf),
            ),
          ),
        }));
        const handBuilt = held.find(
          ({ utilities }) => utilities.has("fixed") && utilities.has("inset-0"),
        );
        const decorative =
          held.some(({ utilities }) => utilities.has("pointer-events-none")) ||
          props.some((prop) => prop.name === "aria-hidden");
        if (handBuilt && !decorative) {
          report({
            message: `fixed inset-0 on <${tag}> builds an overlay by hand. Use ${layer}.`,
            node: handBuilt.prop.node,
          });
        }
      },
    });
  },
  { primitives: "design-system" },
);
