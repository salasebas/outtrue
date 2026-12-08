# Changelog

## Unreleased

- The rules read the `<template>` of `.vue` files under ESLint with `vue-eslint-parser`: `class` and `:class`, the tags and their props. `<base-button>` is read as `BaseButton`. A `.vue` file in the `primitives` folder counts as a primitive, and `index-in-sync` accepts a line that names one. The README has the config. Oxlint still lints only the `<script>` block of a `.vue` file.
- The rules read the markup of `.svelte` files under ESLint with `svelte-eslint-parser`: `class="..."`, `class={...}` and `class:name`, the tags and their props. A `.svelte` file in the `primitives` folder counts as a primitive, and `index-in-sync` accepts a line that names one. The README has the config. Oxlint still lints only the `<script>` block of a `.svelte` file.
- `layout-only-classname`, `no-reach-in-selectors` and `no-rebuilt-primitives` read every class attribute of an element. On an element with both `class` and `className` they used to read only the first.

## 0.7.0

2026-12-06

- The class rules read a `class` attribute the same as `className`, so they cover the JSX of Solid, Preact and Qwik. `layout-only-classname` and `no-template-classname` name the attribute the file uses, and `classname-passthrough` reports a `class` prop that never reaches an element.

## 0.6.0

2026-12-02

- The rules now run under ESLint as well as Oxlint. Register the plugin as `design-system` in a flat config with `@typescript-eslint/parser`, on ESLint 9.30 or later, and take `rules` from a shipped config. Both linters report the same messages in the same places and `eslint --fix` writes the same fixes. The baseline counts what an `eslint-disable` comment silences the way ESLint reads it.
- The plugin ships `configs.base`, `configs.recommended` and `configs.all` with the same rules as the JSON files, and its types now pass `defineConfig` in a typed `eslint.config.ts`. Write `rules: outtrue.configs.recommended.rules`.
- `oxlint` is now an optional peer, so npm no longer installs it automatically. Install it next to `outtrue` to lint with Oxlint.

## 0.5.0

2026-11-30

- An alias that points at a folder the project does not have is now reported when `primitives` itself exists, such as `components/ui` in a project with no `src` folder. It used to leave `layout-only-classname` and `no-reach-in-selectors` quiet. It is reported from a file that imports through the alias, and the message names the alias to set.
- `icon-button-label` accepts a `title` as the label, since it gives the button a name a screen reader announces. Set `labels` to `["aria-label", "aria-labelledby"]` to keep reporting it.

## 0.4.0

2026-11-30

- `no-raw-values` names the step for a whole-pixel width on a ring, border, outline, divider or underline, so `focus-visible:ring-[3px]` is reported as `focus-visible:ring-3`, and `oxlint --fix` writes it.
- A `primitives` folder that is missing because the project has no `src` folder is now reported, where it used to leave the primitive rules quiet. It is reported from a file that imports through the alias, and the message names the alias to set: `{ "@/": "" }`. A folder with no such file, such as a workspace root, is still left alone.

## 0.3.1

2026-11-30

- Removed `single-export-default`. Whether a component is a default or a named export is a module convention that the `import` plugin rules already cover in both directions, and the rule contradicted `import/no-default-export`. Delete `design-system/single-export-default` from a config that names it; `all` no longer turns it on.

## 0.3.0

2026-11-28

Upgrading from 0.2:

- Regenerate the baseline with `OUTTRUE_BASELINE=off npx oxlint -f json . | npx outtrue-baseline <file>`. Silenced violations no longer count and more cases are recognized, so a 0.2 baseline can be above the real count, and a file under its count fails.
- Folders are now read from the nearest `package.json`, not from where Oxlint runs. In a monorepo linted from its root, write `primitives`, `layers` and `surfaces` relative to the package: `src/components/ui`, not `apps/web/src/components/ui`. The old form still works. Oxlint prints a one-time deprecation notice with the value to write, on stderr, so it never fails the run.
- The peer range is now `oxlint >=1.92.0 <2`. JS plugins are still alpha in Oxlint, so a new major is checked before the range opens.
- `oxlint --fix` writes Tailwind v4 class names, such as `p-0.75` or `w-50`. On Tailwind v3 review the fixes, or don't run `--fix`.
- `withBaseline` needs `oxlint.config.ts`, which Oxlint loads with Node's type stripping, so Node 22.18 or later. The plugin itself runs on `^20.19.0 || >=22.12.0`.

- Folders are read from the nearest `package.json` at or below the directory Oxlint runs in, so a monorepo linted from its root works. Baseline keys stay relative to where Oxlint runs.
- The shared `primitives` setting can be an aliased import prefix such as `@/components/ui/` for every rule, and `settings["design-system"].alias` sets the alias once.
- `layers` in `one-way-imports` and `surfaces` in `no-cross-surface-imports` can be written as an aliased import prefix or with a trailing slash, like `primitives`.
- `one-way-imports` puts the shared primitives folder below `src/components` and `src/app` when `layers` is not set.
- `layout-only-classname`, `no-reach-in-selectors` and `complete-composition` know a primitive imported from the folder's index, such as `@/components/ui`.
- A violation silenced with an `oxlint-disable` comment no longer counts against the file's baseline.
- `no-raw-values` leaves `href`, `to`, `id` and other attributes that hold a reference, so `href="#feed"` is not read as a color.
- `closed-variants` and `no-boolean-variants` only check props: a type named `…Props` or the type of a component's first parameter.
- `no-theme-overrides` no longer reads `dark:text-sm/6` or `dark:bg-opacity-50` as a color.
- `no-duplicate-primitives` leaves the files Next.js names inside `app`, such as `icon.tsx` and `loading.tsx`.
- `icon-button-label` counts anything imported from an icon library as an icon, so `<X />` from `lucide-react` is checked. It takes `libraries`.
- `no-cross-surface-imports` accepts a `primitives` folder written with a trailing slash.
- `oxlint --fix` rewrites a length that is a step on the spacing scale, `w-4 h-4`, a raw token listed in `suggest` and a deprecated import path.
- `settings["design-system"].functions` sets the class functions once for every rule that reads classes.
- `outtrue-baseline` takes the file to write, and `OUTTRUE_BASELINE=off` makes the rules ignore the baseline, so one command rewrites an existing baseline.
- Added `withBaseline`, which passes every rule its part of the baseline file in `oxlint.config.ts`.
- In an editor, the missing-folder warning stays on one file instead of disappearing.
- The package installs on the Node versions Oxlint supports, `^20.19.0 || >=22.12.0`.
- With several primitives folders and no `layers`, `one-way-imports` puts them all on the lowest level instead of ordering them against each other.
- A negative length in brackets, such as `mt-[-16px]`, is reported without a fix.
- A folder written from the repo root, such as `apps/web/src/components/ui`, still resolves in that package, and a one-time deprecation notice goes to stderr instead of a lint error.
- A `package.json` inside the source folder, such as `src/app/package.json`, no longer moves the package root. A folder counts as a package when it holds the first folder of `alias` or `primitives`, `src` by default.
- The missing-folder warning is only given in the package Oxlint runs in, so a monorepo package without primitives is not reported.
- With `alias` set, the default folders follow the alias: `@/design-system` for `primitives`, `@/design-system/INDEX.md` for `index`, `@/components` for `surfaces` and `@/components` and `@/app` for `layers`.
- `outtrue-baseline` leaves out the missing-folder warning and the under-count message.
- A `disable-line` block comment before the code on its line no longer counts as silencing it, as in Oxlint.
- In an editor, a primitive file added to a subfolder of the primitives folder is picked up.
- The fixes keep a variant (`min-[320px]:w-80`) and a modifier with a slash of its own (`bg-primary/[calc(1/2)]`).
- `w-* h-*` is still reported but only fixed to `size-*` when `size-` takes the value and nothing else on the element sets a width or height, so a theme key such as `w-card h-card` and `size-8 w-4 h-4` are left as they are.
- A cva variant key and a class in a shared constant are reported but no longer rewritten.
- `no-raw-values` leaves `content`, `action`, `formAction`, `headers`, `itemID`, `itemRef`, `poster` and the ARIA attributes that hold ids, a `#` inside `url()` or quoted text, and `content-[...]`.
- `no-theme-overrides` reads `dark:shadow-*` as a color only when it looks like one, so a theme shadow such as `dark:shadow-card` is left.
- `no-rebuilt-primitives` names `Input` only for an input that takes text, and leaves a `fixed inset-0` layer with `aria-hidden` or `pointer-events-none`.
- `no-reach-in-selectors` leaves an arbitrary variant that targets the element itself, such as `[&:hover]` or `[&[data-state=open]]`.
- `index-in-sync` matches an index line that names the file with its extension, such as `components/button.tsx`.
- `index-in-sync` only reads a line as an entry when its code span names a file or a path, so `- Package manager: \`pnpm\`` in `AGENTS.md` is left. A path to a folder that exists, such as `src/app`, is left too.
- `single-export-default` only reports a lone export it can rewrite, a plain function. `forwardRef`, `createContext`, enums, classes and values are left. It stays out of `recommended` and is on in `all`.
- `icon-button-label` reports an icon-only button whose `aria-label` or `aria-labelledby` is empty or only spaces.

## 0.2.2

2026-11-27

- `icon-button-label` leaves a button with `aria-hidden`, or one rendered as a non-interactive element through a literal `as` prop. `aria-hidden={false}` and `aria-hidden="false"` are still reported.
- `no-theme-overrides` no longer reads a named width such as `border-hairline` or `border-t-hairline` as a color. It takes `sizes`, which lists more width names.
- `no-rebuilt-primitives` counts `<input hidden>` as a hidden input, and no longer reports an `<output>` that fills the screen as a hand-built overlay.
- `classname-passthrough` follows `className` under the name it was destructured to, and when it is forwarded as the fallback of a destructuring default.
- `no-raw-values` reads a number sign followed only by digits, such as `#1234`, as text unless the attribute paints, like `fill` or `stroke`.

## 0.2.1

2026-11-27

- `layout-only-classname` takes `allowFor`, which lists `allow` patterns per component name, such as padding on `Card` or `Dialog.Content`.
- `layout-only-classname` tests `allow` patterns against a class with its variants as well as without, so `hover:bg-muted` can be allowed while `bg-muted` is still reported.
- `no-cross-surface-imports` takes `composers`, the surfaces that may import any other, such as an app shell.

## 0.2.0

2026-11-25

- A `primitives` folder that does not exist is now reported instead of silently turning the primitive rules off. The same goes for a project with no folder set and no `src/design-system`.
- `layout-only-classname` accepts `sr-only` and `not-sr-only` on a primitive.
- Added `wrapped-libraries`, `no-duplicate-primitives`, `no-boolean-variants` and `no-theme-overrides`.
- `recommended` now includes `no-rebuilt-primitives`, `no-duplicate-primitives` and `wrapped-libraries`.
- `no-rebuilt-primitives` only names a primitive whose file exists, unless `elements` or `overlay` is set.
- `no-inline-style` leaves a color to `no-raw-values`, so one line is no longer reported twice.
- `prefer-shorthand` takes `square`, `dvh` and `zIndex` to turn each check off.
- `primitive-naming` no longer bans `new`, `free` and `settings`.

## 0.1.3

2026-11-25

- No rule changes. The repository is now a single package.

## 0.1.2

2026-11-25

- The primitives folder is set once, under `settings["design-system"].primitives`, for every rule that needs it.
- Fixed false errors in several rules.

## 0.1.1

2026-11-24

- Added `no-template-classname`.
- `layout-only-classname` accepts more placement classes.

## 0.1.0

2026-11-24

- First release.
