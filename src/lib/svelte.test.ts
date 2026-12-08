import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "vitest";

import { eslint } from "../rules/rule.test-utils.ts";

const PAGE = "src/routes/+page.svelte";

const PRIMITIVE = "src/lib/components/ui/button/button.svelte";

const SETTINGS = {
  alias: { "$lib/": "src/lib/" },
  primitives: "src/lib/components/ui",
};

const BUTTON = [
  '<script lang="ts">',
  "  let { children, class: className } = $props();",
  "</script>",
  "",
  "<button class={className}>{@render children?.()}</button>",
  "",
].join("\n");

function place(code: string, needle: string) {
  const before = code.slice(0, code.indexOf(needle)).split("\n");

  return `${before.length}:${(before.at(-1) ?? "").length + 1}`;
}

function lintSvelte(
  rule: string,
  files: Record<string, string>,
  options?: Record<string, unknown>,
  settings: Record<string, unknown> = SETTINGS,
) {
  return eslint(
    {
      files: { [PRIMITIVE]: BUTTON, ...files },
      rules: { [rule]: options },
      settings,
    },
    (_directory, diagnostics) =>
      diagnostics.map(
        ({ column, filename, line, message }) =>
          `${filename} ${line}:${column} ${message}`,
      ),
  );
}

test("reads classes from text, code, a script constant and a class directive", () => {
  const page = [
    '<script lang="ts">',
    '  const BASE = "h-[7px]";',
    "  let { active } = $props();",
    "</script>",
    "",
    '<div class="w-[13px]"></div>',
    '<div class={cn(BASE, active && "p-[5px]")}></div>',
    "<div class:m-[3px]={active}></div>",
    "",
  ].join("\n");

  expect(lintSvelte("no-raw-values", { [PAGE]: page })).toStrictEqual([
    `${PAGE} ${place(page, '"h-[7px]"')} h-[7px] hardcodes a length. 7px is h-1.75 on the spacing scale.`,
    `${PAGE} ${place(page, "w-[13px]")} w-[13px] hardcodes a length. 13px is w-3.25 on the spacing scale.`,
    `${PAGE} ${place(page, '"p-[5px]"')} p-[5px] hardcodes a length. 5px is p-1.25 on the spacing scale.`,
    `${PAGE} ${place(page, "m-[3px]")} m-[3px] hardcodes a length. 3px is m-0.75 on the spacing scale.`,
  ]);
});

test("fixes a class written whole and leaves a mixed value and a directive", () => {
  const page = [
    '<div class="w-[16px]"></div>',
    '<div class={active ? "p-[16px]" : "p-0"}></div>',
    "<div class=\"m-[16px] {active ? 'flex' : ''}\"></div>",
    "<div class:h-[16px]={active}></div>",
    "",
  ].join("\n");

  const fixed = eslint(
    {
      args: ["--fix"],
      files: { [PRIMITIVE]: BUTTON, [PAGE]: page },
      rules: { "no-raw-values": undefined },
      settings: SETTINGS,
    },
    (directory) => readFileSync(join(directory, PAGE), "utf8"),
  );

  expect(fixed).toBe(
    [
      '<div class="w-4"></div>',
      '<div class={active ? "p-4" : "p-0"}></div>',
      "<div class=\"m-[16px] {active ? 'flex' : ''}\"></div>",
      "<div class:h-[16px]={active}></div>",
      "",
    ].join("\n"),
  );
});

test("follows an import in the script block to the primitives folder", () => {
  const page = [
    '<script lang="ts">',
    '  import { Button } from "$lib/components/ui/button";',
    '  import { Chart } from "$lib/charts";',
    "</script>",
    "",
    '<Button class="mt-2 bg-red-500">Save</Button>',
    '<Chart class="bg-red-500" />',
    "",
  ].join("\n");

  expect(lintSvelte("layout-only-classname", { [PAGE]: page })).toStrictEqual([
    `${PAGE} ${place(page, 'class="mt-2')} class on <Button> can only place it or arrange its children: margin, size, position and flex or grid layout. bg-red-500 restyles the component. Use a prop, or add a variant in $lib/components/ui/button.`,
  ]);
});

test("reads only the classes a mixed value writes whole", () => {
  const page = [
    '<script lang="ts">',
    '  import { Button } from "$lib/components/ui/button";',
    "  let { large, tone } = $props();",
    "</script>",
    "",
    "<Button class=\"mt-{large ? '4' : '2'}\">Save</Button>",
    "<Button class=\"bg-red-500 {large ? 'rounded-none' : 'mx-2'} border-{tone}-500\">Save</Button>",
    "",
  ].join("\n");

  expect(lintSvelte("layout-only-classname", { [PAGE]: page })).toStrictEqual([
    `${PAGE} ${place(page, 'class="bg-red-500')} class on <Button> can only place it or arrange its children: margin, size, position and flex or grid layout. bg-red-500, rounded-none restyle the component. Use a prop, or add a variant in $lib/components/ui/button.`,
  ]);
});

test("finds the primitives a Svelte file holds", () => {
  const page = [
    '<div class="fixed inset-0">',
    '  <button type="button">Close</button>',
    "  <textarea></textarea>",
    "</div>",
    "",
  ].join("\n");

  expect(
    lintSvelte("no-rebuilt-primitives", {
      "src/lib/components/ui/dialog/dialog.svelte": BUTTON,
      "src/lib/components/ui/textarea/textarea.stories.svelte": BUTTON,
      [PAGE]: page,
    }),
  ).toStrictEqual([
    `${PAGE} ${place(page, "class=")} fixed inset-0 on <div> builds an overlay by hand. Use Dialog.`,
    `${PAGE} ${place(page, "<button")} <button> rebuilds a primitive the design system already has. Use Button.`,
  ]);
});

test("reports a button that holds only an icon and has no label", () => {
  const page = [
    '<script lang="ts">',
    '  import { Button } from "$lib/components/ui/button";',
    '  import { XIcon } from "lucide-svelte";',
    "  let { label, icon, ...rest } = $props();",
    "</script>",
    "",
    "<Button><XIcon /></Button>",
    '<Button aria-label=""><XIcon /></Button>',
    "<Button aria-label={label}><XIcon /></Button>",
    "<Button bind:title={label}><XIcon /></Button>",
    "<Button {...rest}><XIcon /></Button>",
    "<Button aria-hidden><XIcon /></Button>",
    "<Button>{@render icon()}</Button>",
    "",
  ].join("\n");

  expect(lintSvelte("icon-button-label", { [PAGE]: page })).toStrictEqual([
    `${PAGE} ${place(page, "<Button><XIcon")} <Button> holds only an icon, so a screen reader has nothing to announce. Add an aria-label that names the action.`,
    `${PAGE} ${place(page, '<Button aria-label=""')} <Button> holds only an icon and its aria-label is empty, so a screen reader has nothing to announce. Write the action in the aria-label.`,
  ]);
});

test("trusts a composition that renders its children or a component it was given", () => {
  const page = [
    '<script lang="ts">',
    '  import * as Select from "$lib/components/ui/select";',
    "  let { children, part } = $props();",
    "</script>",
    "",
    "<Select.Root>",
    "  <Select.Trigger />",
    "</Select.Root>",
    "<Select.Root>",
    "  <div>{@render children?.()}</div>",
    "</Select.Root>",
    "<Select.Root>",
    "  <slot />",
    "</Select.Root>",
    "<Select.Root>",
    "  <svelte:component this={part} />",
    "</Select.Root>",
    "",
  ].join("\n");

  expect(
    lintSvelte(
      "complete-composition",
      { [PAGE]: page },
      { parts: { "Select.Root": ["Select.Trigger", "Select.Content"] } },
    ),
  ).toStrictEqual([
    `${PAGE} ${place(page, "<Select.Root>")} <Select.Root> is missing Select.Content. Use every required part, as in the component's full example.`,
  ]);
});

test("takes a template literal as built and a mixed value as written", () => {
  const page = [
    "<div class=\"mt-2 {active ? 'flex' : 'hidden'}\"></div>",
    "<div class={`mt-2 ${tone}`}></div>",
    "",
  ].join("\n");

  expect(lintSvelte("no-template-classname", { [PAGE]: page })).toStrictEqual([
    `${PAGE} ${place(page, "class={`")} class is built with a template literal. Compose classes with cn().`,
  ]);
});

test("matches an index line that names a Svelte file", () => {
  const index = "src/lib/components/ui/INDEX.md";

  expect(
    lintSvelte(
      "index-in-sync",
      {
        [index]:
          "- Runs an action: `ui/button/button.svelte`\n- Was removed: `gone.svelte`\n",
      },
      { index },
    ),
  ).toStrictEqual([
    `${PRIMITIVE} 1:1 ${index} lists gone.svelte and no component file matches it. Remove the line or fix the path.`,
  ]);
});

test("sees an import through an alias that points nowhere", () => {
  const page = [
    '<script lang="ts">',
    '  import { Button } from "$lib/components/ui/button";',
    "</script>",
    "",
    "<Button>Save</Button>",
    "",
  ].join("\n");

  expect(
    lintSvelte("layout-only-classname", { [PAGE]: page }, undefined, {
      ...SETTINGS,
      alias: { "$lib/": "lib/" },
    }),
  ).toStrictEqual([
    `${PAGE} 1:1 $lib/ is read as lib/, which does not exist, so an import through $lib/ is not followed to its file. When the code sits at the root, set settings["design-system"].alias to { "$lib/": "" }.`,
  ]);
});
