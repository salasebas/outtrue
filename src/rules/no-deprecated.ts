import { innerRange, type Node } from "../lib/ast.ts";
import { ratcheted } from "../lib/ratchet.ts";

export const noDeprecated = ratcheted<{
  components?: Record<string, string>;
  imports?: Record<string, string>;
  props?: Record<string, string>;
}>(
  {
    components: { additionalProperties: { type: "string" }, type: "object" },
    imports: { additionalProperties: { type: "string" }, type: "object" },
    props: { additionalProperties: { type: "string" }, type: "object" },
  },
  (
    _file,
    { components = {}, imports = {}, props = {} },
    report,
    { template },
  ) =>
    template.visitor(
      {
        element({ name, node, props: given }) {
          const component = components[name];
          if (component) {
            report({
              message: `<${name}> is deprecated. Use ${component}.`,
              node,
            });
          }
          for (const prop of given) {
            const replacement = prop.name
              ? props[`${name}.${prop.name}`]
              : null;
            if (replacement) {
              report({
                message: `${prop.name} on <${name}> is deprecated. Use ${replacement}.`,
                node: prop.node,
              });
            }
          }
        },
      },
      {
        ImportDeclaration(node: Node) {
          const { source } = node;
          const from = source?.value;
          const replacement = typeof from === "string" ? imports[from] : null;
          if (!(source && typeof from === "string" && replacement)) {
            return;
          }
          const inner = innerRange(source, from);
          report({
            fix: inner
              ? (fixer) => fixer.replaceTextRange([...inner], replacement)
              : undefined,
            message: `${from} is deprecated. Import from ${replacement}.`,
            node: source,
          });
        },
      },
    ),
);
