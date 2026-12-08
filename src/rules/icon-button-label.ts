import { cookedOf } from "../lib/ast.ts";
import { importedFrom } from "../lib/paths.ts";
import { ratcheted } from "../lib/ratchet.ts";
import {
  type TemplateElement,
  textProp,
  type ValuePart,
  wholeValue,
} from "../lib/template.ts";

const INTERACTIVE = new Set(["a", "button", "summary"]);

function isSilent(element: TemplateElement) {
  const hidden = element.props.find((prop) => prop.name === "aria-hidden");
  if (hidden) {
    const value = wholeValue(hidden);
    const exposed =
      value?.kind === "text"
        ? value.text === "false"
        : value?.node.type === "Literal" &&
          (value.node.value === false || value.node.value === "false");
    if (!exposed) {
      return true;
    }
  }
  const as = textProp(element, "as");
  return typeof as === "string" && !INTERACTIVE.has(as);
}

function isBlank(part: ValuePart) {
  if (part.kind === "text") {
    return part.text.trim() === "";
  }
  const value = part.node;
  if (value.type === "Literal") {
    return typeof value.value !== "string" || value.value.trim() === "";
  }
  if (value.type === "TemplateLiteral" && !value.expressions?.length) {
    return (value.quasis ?? []).every(
      (quasi) => (cookedOf(quasi) ?? "").trim() === "",
    );
  }
  return false;
}

export const iconButtonLabel = ratcheted<{
  components?: string[];
  icons?: string;
  labels?: string[];
  libraries?: string[];
}>(
  {
    components: { items: { type: "string" }, type: "array" },
    icons: { type: "string" },
    labels: { items: { type: "string" }, type: "array" },
    libraries: { items: { type: "string" }, type: "array" },
  },
  (
    file,
    {
      components = ["Button"],
      icons = "^Icon|Icon$|^svg$",
      labels = ["aria-label", "aria-labelledby", "title"],
      libraries = [
        "lucide-react",
        "@heroicons/react",
        "@phosphor-icons/react",
        "@radix-ui/react-icons",
        "@tabler/icons-react",
        "@remixicon/react",
        "react-icons",
      ],
    },
    report,
    { alias, template },
  ) => {
    const icon = new RegExp(icons);
    const { collect, sources } = importedFrom(libraries, file, alias);
    const isIcon = (element: TemplateElement) =>
      icon.test(element.name) || sources.has(element.root ?? "");
    return template.visitor(
      {
        element(element) {
          const { name } = element;
          if (!components.includes(name) || isSilent(element)) {
            return;
          }
          const given = element.props.filter((prop) =>
            labels.includes(prop.name ?? ""),
          );
          if (
            element.spread ||
            given.some((prop) => !prop.value.every(isBlank))
          ) {
            return;
          }
          const content = element
            .children()
            .filter(
              (child) => !(child.kind === "text" && child.text.trim() === ""),
            );
          const iconOnly =
            content.length > 0 &&
            content.every(
              (child) => child.kind === "element" && isIcon(child.element),
            );
          if (iconOnly) {
            report({
              message:
                given.length > 0
                  ? `<${name}> holds only an icon and its ${given[0]?.name ?? "label"} is empty, so a screen reader has nothing to announce. Write the action in the aria-label.`
                  : `<${name}> holds only an icon, so a screen reader has nothing to announce. Add an aria-label that names the action.`,
              node: element.node,
            });
          }
        },
      },
      { ImportDeclaration: collect },
    );
  },
);
