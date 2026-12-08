# outtrue

[![npm downloads](https://img.shields.io/npm/dt/outtrue)](https://www.npmjs.com/package/outtrue)

Oxlint rules that keep your code on your design system. Every error names the fix, so agents and people correct it in the same run.

```tsx
<Button className="mt-[16px] rounded-full">Save</Button>
```

```
error design-system(no-raw-values): mt-[16px] hardcodes a length. 16px is mt-4 on the spacing scale.
error design-system(layout-only-classname): className on <Button> can only place it or arrange its children: margin, size, position and flex or grid layout. rounded-full restyles the component. Use a prop, or add a variant in @/components/ui/button.
```

The rules are written for React and Tailwind v4. The class rules read Tailwind class names in `className`, and in `class` as Solid, Preact and Qwik write it. `oxlint --fix` writes v4 names. The import, component and attribute rules work with any styling. Oxlint `>=1.92.0 <2` is supported.

```sh
npm i -D oxlint outtrue
```

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"],
  "settings": { "design-system": { "primitives": "src/components/ui" } }
}
```

Set `primitives` to the folder that holds yours. The default is `src/design-system`, or `@/design-system` through your `alias`. A folder that does not exist is reported as an error.

## First run

A codebase that has never seen the rules will break some of them. Let Oxlint rewrite what has one exact replacement, then read what is left:

```sh
npx oxlint --fix
```

To fix the rest over time, record it in a baseline so only new violations fail. See [OPTIONS.md](OPTIONS.md#existing-codebases).

## Configuration

Primitives are the components the design system owns, such as `Button` and `Dialog`. `primitives` is the folder that holds them, and `alias` maps an import prefix to a folder, so `@/components/ui/button` is read as `src/components/ui/button`. The default alias is `@/` to `src/`.

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"],
  "settings": {
    "design-system": {
      "alias": { "~/": "app/" },
      "primitives": "~/components/ui"
    }
  }
}
```

A project with no `src` folder, where `@/components/ui/button` is `components/ui/button`, points the alias at the root:

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"],
  "settings": {
    "design-system": {
      "alias": { "@/": "" },
      "primitives": "@/components/ui"
    }
  }
}
```

Folders are read from the nearest `package.json`, so in a monorepo linted from its root one setting covers every package:

```json
{
  "extends": ["./node_modules/outtrue/configs/recommended.json"],
  "settings": { "design-system": { "primitives": "src/components/ui" } }
}
```

That is `apps/web/src/components/ui` for `apps/web` and `apps/docs/src/components/ui` for `apps/docs`. A folder written from the repo root, such as `apps/web/src/components/ui`, still works and prints a deprecation notice once.

`withBaseline`, which applies the baseline, goes in `oxlint.config.ts`, which needs Node 22.18 or later. See [OPTIONS.md](OPTIONS.md#existing-codebases).

There are three configs. `base` has the three rules to start with, `recommended` adds twelve more and `all` turns on all twenty-three.

Current list of rules:

- `no-raw-values`: hardcoded lengths and colors in classes, attributes and inline styles. A color in a `data-*` attribute counts too, since it skips the tokens the same way.
- `layout-only-classname`: a `className` or `class` that restyles a primitive instead of placing it.
- `one-way-imports`: an import from a level above.
- `no-rebuilt-primitives`: a raw `<button>`, `<input>` or hand-built overlay where a primitive exists.
- `no-duplicate-primitives`: a component file named like a primitive, such as `billing/button.tsx`.
- `wrapped-libraries`: a library the design system wraps, such as Base UI or Radix, imported outside it.
- `index-in-sync`: a component missing from the index or an index line whose file is gone.
- `complete-composition`: a composable component used without a required part.
- `closed-variants`: a `variant` or `size` prop typed as any string.
- `semantic-tokens-only`: a raw palette class such as `text-gray-900` outside the design system.
- `no-deprecated`: a deprecated component, prop or import path.
- `primitive-naming`: a primitive named after a page or a variant, such as `pricing-card-pro`.
- `no-boolean-variants`: a primitive prop such as `isPrimary` or `large` where a `variant` or `size` value belongs.
- `no-theme-overrides`: a color set for one theme at the call site, such as `dark:bg-gray-900`.
- `prefer-shorthand`: `w-4 h-4`, `h-screen` and an arbitrary `z-[n]`.
- `no-template-classname`: a `className` or `class` built with a template literal.
- `icon-button-label`: an icon-only button with no `aria-label` or `title`, or an empty one.
- `no-cross-surface-imports`: one part of the product importing a component from another.
- `no-reach-in-selectors`: a class that styles the inside of a primitive, such as `[&_svg]:size-4`.
- `known-tokens`: a color step the theme does not define, such as `bg-gray-150`.
- `classname-passthrough`: a primitive that accepts `className` or `class` and never applies it.
- `no-important`: the `!` modifier.
- `no-inline-style`: a fixed value in a `style` object.

Every rule has options for your folders, names and exceptions. They are in [OPTIONS.md](OPTIONS.md), along with how to adopt the rules in a codebase that already breaks them.

## ESLint

Oxlint is the default, and the same rules run under ESLint 9.30 or later with a flat config and `@typescript-eslint/parser` 8.40 or later. They report the same messages in the same places.

```sh
npm i -D eslint @typescript-eslint/parser outtrue
```

Create `eslint.config.mjs`:

```js
import parser from "@typescript-eslint/parser";
import { defineConfig } from "eslint/config";
import outtrue from "outtrue";

export default defineConfig({
  files: ["**/*.{js,jsx,ts,tsx}"],
  languageOptions: {
    parser,
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
  plugins: { "design-system": outtrue },
  rules: outtrue.configs.recommended.rules,
  settings: { "design-system": { primitives: "src/components/ui" } },
});
```

Register the plugin as `design-system`. The rule ids in the shipped configs, the ids in disable comments and the `settings` key all use that name. Take `rules` from `outtrue.configs.base`, `outtrue.configs.recommended` or `outtrue.configs.all`. They are typed, so the config needs no cast. The options and `settings["design-system"]` are the ones in [OPTIONS.md](OPTIONS.md), and `eslint --fix` writes the same fixes.

Disable comments are `eslint-disable`, since ESLint does not read `oxlint-disable`. `outtrue-baseline` reads Oxlint's JSON output, so write the baseline file with Oxlint.

`@typescript-eslint/parser` does not support TypeScript 7 yet. On a TypeScript 7 project, alias `typescript` to `@typescript/typescript6` and install TypeScript 7 as `@typescript/native`, so `tsc` stays on 7:

```json
{
  "devDependencies": {
    "@typescript/native": "npm:typescript@7",
    "typescript": "npm:@typescript/typescript6"
  }
}
```

### Svelte

The rules also read the markup of a `.svelte` file. They do so under ESLint with `svelte-eslint-parser` 1.0 or later. Oxlint lints only the `<script>` block of a `.svelte` file, so the markup never reaches the rules there.

```sh
npm i -D svelte-eslint-parser
```

Give `defineConfig` in `eslint.config.mjs` a second config, for `.svelte` files:

```js
import svelteParser from "svelte-eslint-parser";

export default defineConfig(
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    // the config above
  },
  {
    files: ["**/*.svelte"],
    languageOptions: {
      parser: svelteParser,
      parserOptions: { parser },
    },
    plugins: { "design-system": outtrue },
    rules: outtrue.configs.recommended.rules,
    settings: {
      "design-system": {
        alias: { "$lib/": "src/lib/" },
        primitives: "src/lib/components/ui",
      },
    },
  },
);
```

The class rules read `class="..."`, `class={...}` and `class:name`. `eslint --fix` rewrites a class written as plain text or as a string in code. A value that mixes text and code, such as `class="px-2 {size}"`, is reported and not fixed, and so is a `class:` directive. In a mixed value the rules read only the classes written whole, so `mt-{size}` is left alone. A `.svelte` file in the `primitives` folder counts as a primitive. `closed-variants` and `no-boolean-variants` read the prop types in its `<script lang="ts">`, as they do in a `.tsx` file. `classname-passthrough` reads the props a function takes, so it does not check a `.svelte` component.

### Vue

The rules read the `<template>` of a `.vue` file under ESLint with `vue-eslint-parser` 10.0 or later. Oxlint lints only the `<script>` block of a `.vue` file.

```sh
npm i -D vue-eslint-parser
```

Give `defineConfig` in `eslint.config.mjs` a second config, for `.vue` files:

```js
import vueParser from "vue-eslint-parser";

export default defineConfig(
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    // the config above
  },
  {
    files: ["**/*.vue"],
    languageOptions: {
      parser: vueParser,
      parserOptions: { parser },
    },
    plugins: { "design-system": outtrue },
    rules: outtrue.configs.recommended.rules,
    settings: { "design-system": { primitives: "src/components/ui" } },
  },
);
```

The class rules read `class` and `:class` on the same tag, and `eslint --fix` rewrites both. A tag with a hyphen is read under the name the script imports, so `<base-button>` and `<BaseButton>` are the same component, and a message names it `<BaseButton>`. A `.vue` file in the `primitives` folder counts as a primitive. A class call such as `cn()` is read inside `:class` and in the script, and not inside another binding of the template. JSX in the `<script>` is read as it is in a `.tsx` file. As in a `.svelte` file, `closed-variants` and `no-boolean-variants` read the prop types in `<script lang="ts">`, and `classname-passthrough` does not check a `.vue` component.

Releases are listed in [CHANGELOG.md](CHANGELOG.md).

<a href="https://interfaces.dev/?utm_source=outtrue">
  <img width="320" height="168" alt="interfaces.dev" src="https://ho1jr3x2dcwdu3t5.public.blob.vercel-storage.com/og-readme.png" />
</a>

Read more in [Interfaces](https://interfaces.dev/?utm_source=outtrue), the first design engineering magazine.

## License

MIT
