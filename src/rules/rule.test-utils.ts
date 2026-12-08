import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { expect } from "vitest";

const binary = fileURLToPath(
  new URL("../../node_modules/.bin/oxlint", import.meta.url),
);

const eslintBinary = fileURLToPath(
  new URL("../../node_modules/.bin/eslint", import.meta.url),
);

const plugin = fileURLToPath(new URL("../plugin.ts", import.meta.url));

const parser = pathToFileURL(
  createRequire(import.meta.url).resolve("@typescript-eslint/parser"),
).href;

const svelteParser = pathToFileURL(
  createRequire(import.meta.url).resolve("svelte-eslint-parser"),
).href;

const vueParser = pathToFileURL(
  createRequire(import.meta.url).resolve("vue-eslint-parser"),
).href;

interface Diagnostic {
  code: string;
  column: number;
  filename: string;
  line: number;
  message: string;
}

export function lint(
  rule: string,
  files: Record<string, string>,
  options?: Record<string, unknown>,
  settings?: Record<string, unknown>,
) {
  const configured = [options?.["primitives"], settings?.["primitives"]]
    .flat()
    .filter(
      (entry): entry is string =>
        typeof entry === "string" && !entry.startsWith("@"),
    );

  return lintBare(rule, {
    files,
    folders: ["src/design-system/components", ...configured],
    options,
    settings,
  });
}

interface Project {
  files: Record<string, string>;
  folders?: string[];
  settings?: Record<string, unknown> | undefined;
}

interface Fixture extends Project {
  args?: string[];
  rules: Record<string, unknown>;
}

type Read<Result> = (
  directory: string,
  diagnostics: Diagnostic[],
  output: { status: number | null; stderr: string },
) => Result;

function enabled({ rules, settings }: Fixture) {
  return {
    rules: Object.fromEntries(
      Object.entries(rules).map(([rule, options]) => [
        `design-system/${rule}`,
        options ? ["error", options] : "error",
      ]),
    ),
    settings: settings && { "design-system": settings },
  };
}

function run<Result>(
  {
    command,
    config,
    linter,
    parse,
    project: { files, folders = [] },
  }: {
    command: [string, string[]];
    config: Record<string, string>;
    linter: string;
    parse: (stdout: string, directory: string) => Diagnostic[];
    project: Project;
  },
  read: Read<Result>,
) {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), "outtrue-")));

  try {
    for (const folder of folders) {
      mkdirSync(join(directory, folder), { recursive: true });
    }

    for (const [path, code] of Object.entries({ ...files, ...config })) {
      const file = join(directory, path);

      mkdirSync(dirname(file), { recursive: true });

      writeFileSync(file, code);
    }

    const { error, status, stderr, stdout } = spawnSync(...command, {
      cwd: directory,
      encoding: "utf8",
      timeout: 20_000,
    });

    if (error) {
      throw error;
    }

    if (status !== 0 && status !== 1) {
      throw new Error(
        `${linter} exited with status ${status}: ${stdout}${stderr}`,
      );
    }

    return read(directory, parse(stdout, directory), { status, stderr });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

interface Reported {
  code: string;
  filename: string;
  labels: { span: { column: number; line: number } }[];
  message: string;
}

export function oxlint<Result>(fixture: Fixture, read: Read<Result>) {
  return run(
    {
      command: [
        binary,
        [
          "--config",
          "config.json",
          "--threads",
          "1",
          "--format",
          "json",
          ...(fixture.args ?? []),
          ".",
        ],
      ],
      config: {
        "config.json": JSON.stringify({
          categories: { correctness: "off" },
          jsPlugins: [{ name: "design-system", specifier: plugin }],
          ...enabled(fixture),
        }),
      },
      linter: "Oxlint",
      parse: (stdout) =>
        (JSON.parse(stdout) as { diagnostics: Reported[] }).diagnostics.map(
          ({ code, filename, labels, message }) => {
            const [label] = labels;

            if (!label) {
              throw new Error(`Oxlint gave ${message} no place`);
            }

            const { column, line } = label.span;

            return { code, column, filename, line, message };
          },
        ),
      project: fixture,
    },
    read,
  );
}

interface Linted {
  filePath: string;
  messages: {
    column: number;
    line: number;
    message: string;
    ruleId: string | null;
  }[];
}

export function eslint<Result>(fixture: Fixture, read: Read<Result>) {
  return run(
    {
      command: [
        eslintBinary,
        ["--format", "json", ...(fixture.args ?? []), "."],
      ],
      config: {
        "eslint.config.mjs": `import parser from ${JSON.stringify(parser)};
import svelteParser from ${JSON.stringify(svelteParser)};
import vueParser from ${JSON.stringify(vueParser)};
import plugin from ${JSON.stringify(pathToFileURL(plugin).href)};

export default [
  { ignores: ["eslint.config.mjs"] },
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    languageOptions: {
      parser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ["**/*.svelte"],
    languageOptions: { parser: svelteParser, parserOptions: { parser } },
  },
  {
    files: ["**/*.vue"],
    languageOptions: {
      parser: vueParser,
      parserOptions: { ecmaFeatures: { jsx: true }, parser },
    },
  },
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts,svelte,vue}"],
    plugins: { "design-system": plugin },
    ...${JSON.stringify(enabled(fixture))},
  },
];
`,
      },
      linter: "ESLint",
      parse: (stdout, directory) =>
        (JSON.parse(stdout) as Linted[]).flatMap(({ filePath, messages }) =>
          messages.map(({ column, line, message, ruleId }) => {
            if (ruleId === null) {
              throw new Error(`ESLint could not lint ${filePath}: ${message}`);
            }

            return {
              code: ruleId.replace(/^(.+)\/(.+)$/, "$1($2)"),
              column,
              filename: relative(directory, filePath).split(sep).join("/"),
              line,
              message,
            };
          }),
        ),
      project: fixture,
    },
    read,
  );
}

export function both<Result>(fixture: Fixture, read: Read<Result>) {
  const placed: Read<{ places: string[]; result: Result }> = (
    directory,
    reported,
    output,
  ) => {
    const diagnostics = reported.toSorted(
      (a, b) =>
        a.filename.localeCompare(b.filename) ||
        a.line - b.line ||
        a.column - b.column,
    );

    return {
      places: diagnostics.map(
        ({ code, column, filename, line, message }) =>
          `${filename}:${line}:${column} ${code} ${message}`,
      ),
      result: read(directory, diagnostics, output),
    };
  };
  const linted = oxlint(fixture, placed);

  expect(eslint(fixture, placed), "ESLint and Oxlint disagree").toStrictEqual(
    linted,
  );

  return linted.result;
}

export function lintBare(
  rule: string,
  {
    options,
    ...project
  }: Project & { options?: Record<string, unknown> | undefined },
) {
  return both(
    { ...project, rules: { [rule]: options } },
    (_directory, diagnostics) => {
      const messages: Record<string, string[]> = Object.fromEntries(
        Object.keys(project.files).map((path) => [path, []]),
      );

      for (const { code, filename, message } of diagnostics) {
        if (code === `design-system(${rule})`) {
          (messages[filename] ??= []).push(message);
        }
      }

      return messages;
    },
  );
}

export function fixed(
  rule: string,
  code: string,
  options?: Record<string, unknown>,
) {
  const path = "src/app/page.tsx";

  return both(
    { args: ["--fix"], files: { [path]: code }, rules: { [rule]: options } },
    (directory) => readFileSync(join(directory, path), "utf8"),
  );
}
