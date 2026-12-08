import type { Rule } from "eslint";

import { type Node } from "./ast.ts";
import { silencer, type Source } from "./directives.ts";
import { jsx } from "./jsx.ts";
import {
  ALIAS,
  type Alias,
  anchorsOf,
  folderOf,
  importsThrough,
  missingFolder,
  packageRoot,
  pathFrom,
  sourceFolder,
  unreadAlias,
} from "./paths.ts";
import { isSvelte, svelte } from "./svelte.ts";
import { type Template } from "./template.ts";
import { hasTemplateBody, vue } from "./vue.ts";

interface Edit {
  range: [number, number];
  text: string;
}

export interface Fixer {
  replaceTextRange: (range: [number, number], text: string) => Edit;
}

export interface Report {
  fix?: ((fixer: Fixer) => Edit) | undefined;
  message: string;
  node: Node;
}

export interface Context extends Source {
  cwd: string;
  filename: string;
  options: unknown[];
  settings?: Record<string, unknown>;
  report: (descriptor: Report) => void;
}

type Host = Omit<Context, "sourceCode"> & { sourceCode: object };

interface Shared {
  alias?: Alias;
  functions?: string[];
  primitives?: string | string[];
}

export interface Project {
  alias: Alias;
  localFolder: (entry: string) => string;
  root: string;
  source: (folder: string) => string;
  template: Template;
}

export type Visitor = Record<string, (node: Node) => void>;

const DESIGN_SYSTEM = "design-system";

const said = new Set<string>();

function sayOnce(notice: string) {
  if (!said.has(notice)) {
    said.add(notice);
    console.warn(`outtrue: ${notice}`);
  }
}

function resolve(context: Context, home: string | undefined) {
  const {
    baseline = {},
    primitives,
    ...given
  } = {
    ...(context.settings?.["design-system"] as Shared | undefined),
    ...(context.options[0] as object | undefined),
  } as { baseline?: Record<string, number> } & Shared;
  const alias = given.alias ?? ALIAS;
  const source = (folder: string) => sourceFolder(folder, alias);
  const written = [primitives ?? []]
    .flat()
    .map((entry) => folderOf(entry, alias));
  const root = packageRoot(
    context.cwd,
    context.filename,
    anchorsOf([source(DESIGN_SYSTEM), ...Object.values(alias), ...written]),
  );
  const nested = pathFrom(context.cwd, root);
  const local = (folder: string) => {
    if (!(nested && folder.startsWith(`${nested}/`))) {
      return folder;
    }
    const inside = folder.slice(nested.length + 1);
    sayOnce(
      `${folder} is written from the repo root, which is deprecated. Folders are read from the nearest package.json, here ${nested}, so write ${inside}.`,
    );
    return inside;
  };
  const configured = primitives === undefined ? undefined : written.map(local);
  const filled =
    configured ?? (home === undefined ? undefined : [source(home)]);

  return {
    baseline,
    configured,
    nested,
    options: { ...given, ...(filled && { primitives: filled }) },
    project: {
      alias,
      localFolder: (entry: string) => local(folderOf(entry, alias)),
      root,
      source,
      template: templateOf(context),
    },
  };
}

function templateOf({ sourceCode }: Context): Template {
  const services = sourceCode.parserServices;
  if (isSvelte(services)) {
    return svelte;
  }
  return hasTemplateBody(services) ? vue(services, sourceCode.text) : jsx;
}

function fromTop(node: Node): Node {
  if (node.type !== "Program" || !node.range || !node.loc) {
    return node;
  }

  const [start, end] = node.range;

  return start === 0
    ? node
    : {
        ...node,
        loc: { end: node.loc.end, start: { column: 0, line: 1 } },
        range: [0, end],
      };
}

const warned = new Map<string, { file: string; rule: string }>();

function primitivesWarning(project: Project, configured?: string[]) {
  const missing = (configured ?? [project.source(DESIGN_SYSTEM)])
    .map((folder) => missingFolder(project.root, folder, project.alias))
    .find(Boolean);
  if (!missing) {
    const unread = unreadAlias(project.root, project.alias);
    return unread
      ? {
          message: `${unread.prefix} is read as ${unread.target}, which does not exist, so an import through ${unread.prefix} is not followed to its file. When the code sits at the root, set settings["design-system"].alias to { "${unread.prefix}": "" }.`,
          prefix: unread.prefix,
        }
      : null;
  }
  const { folder, through } = missing;
  const lead = configured
    ? `primitives is set to ${folder}, which does not exist, so the rules that check primitives report nothing. Point it at the folder that holds yours.`
    : `No primitives folder is set and ${folder} does not exist, so the rules that check primitives report nothing. Set settings["design-system"].primitives to the folder that holds yours.`;
  return through
    ? {
        message: `${lead} ${through.prefix} is read as ${through.target}, which does not exist either. When the code sits at the root, set settings["design-system"].alias to { "${through.prefix}": "" }.`,
        prefix: through.prefix,
      }
    : { message: lead, prefix: null };
}

export function ratcheted<Options>(
  properties: Record<string, unknown>,
  create: (
    file: string,
    options: Options,
    report: (report: Report) => void,
    project: Project,
  ) => Visitor,
  defaults?: { primitives: string },
) {
  return {
    create(host: Host): Visitor {
      const context = host as Context;
      const { baseline, configured, nested, options, project } = resolve(
        context,
        defaults?.primitives,
      );

      const file = pathFrom(project.root, context.filename);
      const counted = pathFrom(context.cwd, context.filename);
      const allowance =
        process.env["OUTTRUE_BASELINE"] === "off"
          ? 0
          : (baseline[counted] ?? 0);
      const reports: Report[] = [];

      const visitor = create(
        file,
        options as Options,
        (report) => {
          reports.push({ ...report, node: fromTop(report.node) });
        },
        project,
      );

      const warning =
        defaults && nested === ""
          ? primitivesWarning(project, configured)
          : null;

      return {
        ...visitor,
        Program(program) {
          visitor["Program"]?.(program);

          if (
            !warning ||
            (warning.prefix !== null &&
              !importsThrough(
                project.template.statements(program),
                warning.prefix,
              ))
          ) {
            return;
          }

          // An editor lints in one long process, so the warning stays on the file and rule it first landed on.
          const holder = warned.get(warning.message) ?? {
            file: context.filename,
            rule: context.id,
          };

          warned.set(warning.message, holder);

          if (holder.file === context.filename && holder.rule === context.id) {
            context.report({
              message: warning.message,
              node: fromTop(program),
            });
          }
        },
        "Program:exit"(program) {
          visitor["Program:exit"]?.(program);

          const isSilenced = silencer(context);
          const silenced = reports.filter(({ node }) => isSilenced(node));
          const open = reports.length - silenced.length;

          // A silenced report still goes to Oxlint, or its comment reads as unused.
          for (const report of open > allowance ? reports : silenced) {
            context.report(report);
          }

          if (open < allowance) {
            context.report({
              message: `${counted} has ${open} of the ${allowance} violations its baseline allows. Lower the baseline to ${open} so it only shrinks.`,
              node: fromTop(program),
            });
          }
        },
      };
    },
    meta: {
      fixable: "code",
      schema: [
        {
          additionalProperties: false,
          properties: {
            baseline: {
              additionalProperties: { type: "number" },
              type: "object",
            },
            ...(defaults && {
              primitives: { items: { type: "string" }, type: "array" },
            }),
            ...properties,
          },
          type: "object",
        },
      ],
      type: "problem",
    } satisfies Rule.RuleMetaData,
  };
}
