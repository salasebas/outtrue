import { type Node } from "./ast.ts";

interface Directive {
  node: Node;
  type: "disable" | "disable-line" | "disable-next-line" | "enable";
  value: string;
}

export interface Source {
  id: string;
  languageOptions?: { parser?: { name?: string } };
  sourceCode: {
    getDisableDirectives: () => { directives: Directive[] };
    parserServices?: unknown;
    text: string;
  };
}

function names(directive: Directive) {
  return directive.value
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
}

export function silencer({ id, languageOptions, sourceCode }: Source) {
  const { directives } = sourceCode.getDisableDirectives();
  const wholeLine = languageOptions?.parser?.name !== "oxlint";

  return (node: Node) => {
    const line = node.loc?.start.line;
    const [offset = 0] = node.range ?? [];
    let off = false;

    for (const directive of directives) {
      const listed = names(directive);
      const comment = directive.node;

      if (!(listed.length === 0 || listed.includes(id))) {
        continue;
      }

      if (directive.type === "disable-line") {
        if (
          comment.loc?.start.line === line &&
          (wholeLine || (comment.range?.[0] ?? 0) >= offset)
        ) {
          return true;
        }
      } else if (directive.type === "disable-next-line") {
        if ((comment.loc?.end.line ?? -1) + 1 === line) {
          return true;
        }
      } else if ((comment.range?.[0] ?? 0) <= offset) {
        off = directive.type === "disable";
      }
    }

    return off;
  };
}
