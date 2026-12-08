import { expect, test } from "vitest";

import { both, lint } from "./rule.test-utils.ts";

const PRIMITIVE = "export default function Fixture() {\n  return <div />;\n}\n";

test("reports raw controls and hand-built overlays", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/button.tsx": PRIMITIVE,
    "src/design-system/components/dialog.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="fixed inset-0">\n      <button type="button">Save</button>\n      <input type="hidden" />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "<button> rebuilds a primitive",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use Dialog");
});

test("leaves the design system itself alone", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/button.tsx":
      'export default function Fixture() {\n  return (\n    <button type="button">Save</button>\n  );\n}\n',
  });

  expect(result["src/design-system/components/button.tsx"]).toHaveLength(0);
});

test("names the primitive for a radio input", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/radio.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <input type="radio" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use Radio.");
});

test("only names primitives the design system has", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/input-field.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="fixed inset-0">\n      <button type="button">Save</button>\n      <textarea />\n    </div>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("trusts the elements option without looking for the files", () => {
  const result = lint(
    "no-rebuilt-primitives",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return <a href="/">Home</a>;\n}\n',
    },
    { elements: { a: "Link" } },
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use Link.");
});

test("leaves a hidden input and a status element that fills the screen", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/dialog.tsx": PRIMITIVE,
    "src/design-system/components/input.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <output className="fixed inset-0">\n      <input hidden readOnly value="name" />\n      <input readOnly value="name" />\n    </output>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "<input> rebuilds a primitive",
  );
});

test("names Input only for an input that takes text", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/input.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <form>\n      <input type="checkbox" />\n      <input type="radio" />\n      <input type="submit" />\n      <input type="range" />\n      <input type="color" />\n      <input type="text" />\n      <input type="email" />\n      <input />\n    </form>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);
});

test("leaves a decorative layer that fills the screen", () => {
  const result = lint("no-rebuilt-primitives", {
    "src/design-system/components/dialog.tsx": PRIMITIVE,
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <main>\n      <div aria-hidden className="fixed inset-0 bg-noise" />\n      <div className="pointer-events-none fixed inset-0" />\n      <div className="fixed inset-0 bg-black/50" />\n    </main>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);
});

test("keeps an input of any type on an explicit input mapping", () => {
  const result = lint(
    "no-rebuilt-primitives",
    {
      "src/app/page.tsx":
        'export default function Fixture() {\n  return <input type="checkbox" />;\n}\n',
    },
    { elements: { input: "Field" } },
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("Use Field.");
});

test("reports the class prop that builds the overlay", () => {
  const overlay =
    '  return <div class="relative" className="fixed inset-0" />;';
  const places = both(
    {
      files: {
        "src/design-system/components/dialog.tsx": PRIMITIVE,
        "src/app/page.tsx": `export default function Fixture() {\n${overlay}\n}\n`,
      },
      rules: { "no-rebuilt-primitives": undefined },
    },
    (_directory, diagnostics) =>
      diagnostics.map(
        ({ column, line, message }) => `${line}:${column} ${message}`,
      ),
  );

  expect(places).toStrictEqual([
    `2:${overlay.indexOf("className") + 1} fixed inset-0 on <div> builds an overlay by hand. Use Dialog.`,
  ]);
});
