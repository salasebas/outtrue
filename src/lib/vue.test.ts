import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "vitest";

import { eslint } from "../rules/rule.test-utils.ts";

const PAGE = "src/pages/index.vue";

const PRIMITIVE = "src/components/ui/button/Button.vue";

const SETTINGS = { primitives: "src/components/ui" };

const BUTTON = [
  "<template>",
  "  <button><slot /></button>",
  "</template>",
  "",
].join("\n");

function place(code: string, needle: string) {
  const before = code.slice(0, code.indexOf(needle)).split("\n");

  return `${before.length}:${(before.at(-1) ?? "").length + 1}`;
}

function lintVue(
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

test("reads classes from class, a bound class and a script constant", () => {
  const page = [
    '<script setup lang="ts">',
    'const BASE = "h-[7px]";',
    "defineProps<{ active: boolean }>();",
    "</script>",
    "",
    "<template>",
    '  <div class="w-[13px]" :class="cn(BASE, active && \'p-[5px]\')" />',
    "  <div v-bind:class=\"{ 'm-[3px]': active }\" />",
    "</template>",
    "",
  ].join("\n");

  expect(lintVue("no-raw-values", { [PAGE]: page })).toStrictEqual([
    `${PAGE} ${place(page, '"h-[7px]"')} h-[7px] hardcodes a length. 7px is h-1.75 on the spacing scale.`,
    `${PAGE} ${place(page, '"w-[13px]"')} w-[13px] hardcodes a length. 13px is w-3.25 on the spacing scale.`,
    `${PAGE} ${place(page, "'p-[5px]'")} p-[5px] hardcodes a length. 5px is p-1.25 on the spacing scale.`,
    `${PAGE} ${place(page, "'m-[3px]'")} m-[3px] hardcodes a length. 3px is m-0.75 on the spacing scale.`,
  ]);
});

test("reads the JSX in the script of a Vue file along with its template", () => {
  const page = [
    '<script lang="tsx">',
    'export const Spacer = () => <div className={cn("w-[13px]")} />;',
    "</script>",
    "",
    "<template>",
    '  <div class="h-[13px]" />',
    "</template>",
    "",
  ].join("\n");

  expect(lintVue("no-raw-values", { [PAGE]: page })).toStrictEqual([
    `${PAGE} ${place(page, '"w-[13px]"')} w-[13px] hardcodes a length. 13px is w-3.25 on the spacing scale.`,
    `${PAGE} ${place(page, '"h-[13px]"')} h-[13px] hardcodes a length. 13px is h-3.25 on the spacing scale.`,
  ]);
});

test("fixes a class in quotes, without quotes and in bound code", () => {
  const page = [
    "<template>",
    '  <div class="w-[16px]" />',
    "  <div class=h-[16px] />",
    "  <div :class=\"active ? 'p-[16px]' : 'p-0'\" />",
    "</template>",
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
      "<template>",
      '  <div class="w-4" />',
      "  <div class=h-4 />",
      "  <div :class=\"active ? 'p-4' : 'p-0'\" />",
      "</template>",
      "",
    ].join("\n"),
  );
});

test("reads both class props of a primitive, by either spelling of its tag", () => {
  const page = [
    '<script setup lang="ts">',
    'import BaseButton from "@/components/ui/button/Button.vue";',
    'import Chart from "@/charts/Chart.vue";',
    "</script>",
    "",
    "<template>",
    '  <BaseButton class="mt-2" :class="\'bg-red-500\'">Save</BaseButton>',
    '  <base-button class="rounded-none">Save</base-button>',
    '  <Chart class="bg-red-500" />',
    "</template>",
    "",
  ].join("\n");

  expect(lintVue("layout-only-classname", { [PAGE]: page })).toStrictEqual([
    `${PAGE} ${place(page, ":class=")} class on <BaseButton> can only place it or arrange its children: margin, size, position and flex or grid layout. bg-red-500 restyles the component. Use a prop, or add a variant in @/components/ui/button/Button.vue.`,
    `${PAGE} ${place(page, 'class="rounded-none"')} class on <BaseButton> can only place it or arrange its children: margin, size, position and flex or grid layout. rounded-none restyles the component. Use a prop, or add a variant in @/components/ui/button/Button.vue.`,
  ]);
});

test("finds the primitives a Vue file holds", () => {
  const page = [
    "<template>",
    '  <div class="fixed inset-0">',
    '    <button type="button">Close</button>',
    "    <textarea />",
    "  </div>",
    "</template>",
    "",
  ].join("\n");

  expect(
    lintVue("no-rebuilt-primitives", {
      "src/components/ui/dialog/Dialog.vue": BUTTON,
      "src/components/ui/textarea/Textarea.stories.vue": BUTTON,
      [PAGE]: page,
    }),
  ).toStrictEqual([
    `${PAGE} ${place(page, "class=")} fixed inset-0 on <div> builds an overlay by hand. Use Dialog.`,
    `${PAGE} ${place(page, "<button")} <button> rebuilds a primitive the design system already has. Use Button.`,
  ]);
});

test("reports a button that holds only an icon and has no label", () => {
  const page = [
    '<script setup lang="ts">',
    'import Button from "@/components/ui/button/Button.vue";',
    'import { XIcon } from "lucide-vue-next";',
    "defineProps<{ label: string }>();",
    "</script>",
    "",
    "<template>",
    "  <Button><XIcon /></Button>",
    '  <Button aria-label=""><XIcon /></Button>',
    '  <Button :aria-label="label"><XIcon /></Button>',
    '  <Button v-model:title="label"><XIcon /></Button>',
    '  <Button v-bind="$attrs"><XIcon /></Button>',
    "  <Button aria-hidden><XIcon /></Button>",
    "  <Button><slot /></Button>",
    "</template>",
    "",
  ].join("\n");

  expect(lintVue("icon-button-label", { [PAGE]: page })).toStrictEqual([
    `${PAGE} ${place(page, "<Button><XIcon")} <Button> holds only an icon, so a screen reader has nothing to announce. Add an aria-label that names the action.`,
    `${PAGE} ${place(page, '<Button aria-label=""')} <Button> holds only an icon and its aria-label is empty, so a screen reader has nothing to announce. Write the action in the aria-label.`,
  ]);
});

test("trusts a composition that renders a slot or a component it was given", () => {
  const page = [
    '<script setup lang="ts">',
    'import { Accordion, AccordionItem } from "@/components/ui/accordion";',
    "defineProps<{ open: boolean; panel: object; fallback: object }>();",
    "</script>",
    "",
    "<template>",
    "  <Accordion>",
    "    <AccordionItem />",
    "  </Accordion>",
    "  <Accordion>",
    "    <div><slot /></div>",
    "  </Accordion>",
    "  <Accordion>",
    '    <component :is="open ? panel : fallback" />',
    "  </Accordion>",
    "</template>",
    "",
  ].join("\n");

  expect(
    lintVue(
      "complete-composition",
      { [PAGE]: page },
      { parts: { Accordion: ["AccordionItem", "AccordionPanel"] } },
    ),
  ).toStrictEqual([
    `${PAGE} ${place(page, "<Accordion>")} <Accordion> is missing AccordionPanel. Use every required part, as in the component's full example.`,
  ]);
});

test("matches an index line that names a Vue file", () => {
  const index = "src/components/ui/INDEX.md";

  expect(
    lintVue(
      "index-in-sync",
      {
        [index]:
          "- Runs an action: `ui/button/Button.vue`\n- Was removed: `Gone.vue`\n",
      },
      { index },
    ),
  ).toStrictEqual([
    `${PRIMITIVE} 1:1 ${index} lists Gone.vue and no component file matches it. Remove the line or fix the path.`,
  ]);
});
