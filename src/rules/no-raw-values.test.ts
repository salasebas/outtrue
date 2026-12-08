import { expect, test } from "vitest";

import { fixed, lint } from "./rule.test-utils.ts";

test("reports hardcoded lengths and colors", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="w-[200px] bg-[#ff0000] p-4" style={{ color: "#fff" }} />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "w-50 on the spacing scale",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "bg-[#ff0000] hardcodes a color",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "#fff is a hardcoded color",
  );
});

test("accepts scale steps, tokens and variables", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="w-50 bg-red-500 text-[length:var(--size)]" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves color text in attributes that hold content", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <input\n      aria-label="oklch(0.7 0.1 250)"\n      defaultValue="#ff0000"\n      placeholder="oklch(0.7 0.1 250)"\n    />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a color inside a longer value and names w-px", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="w-[1px] shadow-[0_1px_2px_rgba(0,0,0,0.1)] [color:#fff] bg-[url(#dots)] [--gap:0.5rem] [perspective:1000px]" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain("1px is w-px");
});

test("accepts arbitrary values that are not a fixed length or color", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="top-[50%] max-w-[65ch] w-[calc(100%-2rem)] translate-x-[-50%] grid-cols-[1fr_2fr] aspect-[16/9] rotate-[3deg] duration-[250ms] leading-[1.4] tracking-[-0.01em] has-[>svg]:px-3 data-[state=open]:flex" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("leaves hashes that are not colors", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture({ color }: { color: string }) {\n  return (\n    <a href="#top" id="#1" style={{ backgroundColor: color, width: "50%" }}>\n      <img alt="#fff" src="/logo.svg#mark" />\n    </a>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reads classes inside cva and constants", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'import { cva } from "class-variance-authority";\n\nconst WIDTHS = { sm: "w-24", lg: "w-[320px]" };\n\nconst variants = cva("inline-flex", {\n  variants: { size: { sm: "h-8", lg: "h-[44px]" } },\n});\n\nexport default function Fixture() {\n  return <div className={WIDTHS.lg}>{variants()}</div>;\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("leaves a local that shadows a constant and still reads the constant", () => {
  const shadowed =
    'const WIDTH = "w-[16px]";\n\nexport const List = ({ items }: { items: string[] }) =>\n  items.map((WIDTH) => <div key={WIDTH} className={WIDTH} />);\n';

  expect(
    lint("no-raw-values", { "src/app/page.tsx": shadowed })["src/app/page.tsx"],
  ).toHaveLength(0);

  expect(
    lint("no-raw-values", {
      "src/app/page.tsx": `${shadowed}\nexport const Box = () => <div className={WIDTH} />;\n`,
    })["src/app/page.tsx"],
  ).toStrictEqual([
    "w-[16px] hardcodes a length. 16px is w-4 on the spacing scale.",
  ]);
});

test("reads a constant that shares its name with a type", () => {
  const before = lint("no-raw-values", {
    "src/app/page.tsx":
      'type Size = keyof typeof Size;\nconst Size = { sm: "w-[16px]" } as const;\n\nexport const Box = () => <div className={Size.sm} />;\n',
  });
  const inner = lint("no-raw-values", {
    "src/app/page.tsx":
      'const Size = { sm: "w-[16px]" } as const;\n\nexport function Box() {\n  type Size = keyof typeof Size;\n  return <div className={Size.sm} />;\n}\n',
  });

  expect(before["src/app/page.tsx"]).toHaveLength(1);

  expect(inner["src/app/page.tsx"]).toHaveLength(1);
});

test("reads a number sign as text unless the attribute paints", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <svg data-issue="#120" id="#4821">\n      <rect fill="#120" />\n      <rect data-tone="#1a2b3c" />\n    </svg>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("leaves an anchor or an id spelled with hex letters", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <nav id="#cafe">\n      <a href="#feed">Feed</a>\n      <Link to="#decade" />\n      <use xlink:href="#bad" />\n      <label htmlFor="#add" aria-controls="#bed" />\n    </nav>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("fixes a length that is a step on the spacing scale", () => {
  expect(
    fixed(
      "no-raw-values",
      'export default function Fixture() {\n  return <div className="md:p-[16px] -mt-[2px] text-[13px] bg-[#fff]" />;\n}\n',
    ),
  ).toContain('className="md:p-4 -mt-0.5 text-[13px] bg-[#fff]"');
});

test("leaves a negative length for a person to rewrite", () => {
  const code =
    'export default function Fixture() {\n  return <div className="mt-[-16px]" />;\n}\n';

  expect(fixed("no-raw-values", code)).toBe(code);

  expect(
    lint("no-raw-values", { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([
    "mt-[-16px] hardcodes a length. Use a step from the scale, or add a token to the theme.",
  ]);
});

test("fixes the utility and leaves an arbitrary variant alone", () => {
  expect(
    fixed(
      "no-raw-values",
      'export default function Fixture() {\n  return (\n    <div className="min-[320px]:w-[320px] max-[600px]:max-w-[600px]" />\n  );\n}\n',
    ),
  ).toContain('className="min-[320px]:w-80 max-[600px]:max-w-150"');
});

test("fixes the classes cva is given and leaves a variant key alone", () => {
  expect(
    fixed(
      "no-raw-values",
      'import { cva } from "cva";\n\nconst variants = cva("p-[4px]", {\n  variants: { spacing: { "p-[4px]": "m-[8px]" } },\n});\n\nexport default function Fixture() {\n  return <div className={variants({ spacing: "p-[4px]" })} />;\n}\n',
    ),
  ).toContain('cva("p-1", {\n  variants: { spacing: { "p-[4px]": "m-2" } },');
});

test("reports a constant other code can read and leaves it for a person to rewrite", () => {
  const code =
    'const SIZES = { small: "p-[8px]" };\n\nexport default function Fixture({ size }: { size: "small" }) {\n  return <div className={SIZES[size]} data-size={SIZES.small} />;\n}\n';

  expect(fixed("no-raw-values", code)).toBe(code);

  expect(
    lint("no-raw-values", { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toHaveLength(1);
});

test("leaves a reference, a target or metadata spelled with hex letters", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <form action="#add" aria-flowto="#cab" aria-errormessage="#bad" aria-details="#fed">\n      <meta content="#fff" itemID="#bed" itemRef="#ace" />\n      <video poster="#bad" />\n      <td headers="#ace" />\n      <button formAction="#add" />\n    </form>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("still reports a color on an attribute that paints", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <svg fill="#fff" color="#abc">\n      <stop stopColor="#123" />\n    </svg>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(3);
});

test("leaves a number sign in a URL, in quoted text or in content", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      "export default function Fixture() {\n  return (\n    <div className=\"bg-[url(/sprite.svg#fed)] bg-[url('#fed')] after:content-['#bad'] [content:'#bad']\" />\n  );\n}\n",
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("still reports a color beside other values", () => {
  const result = lint("no-raw-values", {
    "src/app/page.tsx":
      'export default function Fixture() {\n  return (\n    <div className="text-[#fff] shadow-[0_0_0_1px_#fff]" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);
});

test("names the width step for a ring, border or outline", () => {
  const code =
    'export default function Fixture() {\n  return (\n    <div className="focus-visible:ring-[3px] border-b-[2px] -outline-offset-[2px] ring-[0.5px] border-[0.125rem]" />\n  );\n}\n';

  expect(
    lint("no-raw-values", { "src/app/page.tsx": code })["src/app/page.tsx"],
  ).toStrictEqual([
    "focus-visible:ring-[3px] hardcodes a length. 3px is focus-visible:ring-3.",
    "border-b-[2px] hardcodes a length. 2px is border-b-2.",
    "-outline-offset-[2px] hardcodes a length. 2px is -outline-offset-2.",
    "ring-[0.5px] hardcodes a length. Use a step from the scale, or add a token to the theme.",
    "border-[0.125rem] hardcodes a length. Use a step from the scale, or add a token to the theme.",
  ]);

  expect(fixed("no-raw-values", code)).toContain(
    'className="focus-visible:ring-3 border-b-2 -outline-offset-2 ring-[0.5px] border-[0.125rem]"',
  );
});
