import { expect, test } from "vitest";

import { lint } from "./rule.test-utils.ts";

test("reports a class that styles the inside of a primitive", () => {
  const result = lint("no-reach-in-selectors", {
    "src/app/page.tsx":
      'import Button from "@/design-system/components/button";\nexport default function Fixture() {\n  return (\n    <Button className="ml-2 [&_svg]:size-4 *:rounded-none">Save</Button>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(2);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "[&_svg]:size-4 on <Button>",
  );

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "*:rounded-none on <Button>",
  );
});

test("lets a primitive style its own inside", () => {
  const result = lint(
    "no-reach-in-selectors",
    {
      "src/components/ui/button.tsx":
        'export default function Button({ className }: { className?: string }) {\n  return (\n    <button className="[&_svg]:size-4 [&_svg]:pointer-events-none" />\n  );\n}\n',
    },
    undefined,
    { primitives: "src/components/ui" },
  );

  expect(result["src/components/ui/button.tsx"]).toHaveLength(0);
});

test("leaves a variant that only targets the component itself", () => {
  const result = lint("no-reach-in-selectors", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\n\nexport default function Fixture() {\n  return (\n    <Button className="[&:hover]:opacity-50 [&.active]:mt-2 [&[data-state=open]]:mt-2 [&:not(:disabled)]:mt-2 [&:has(>img)]:mt-2 [&.is\\_active]:mt-2" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(0);
});

test("reports a variant with a combinator", () => {
  const result = lint("no-reach-in-selectors", {
    "src/app/page.tsx":
      'import { Button } from "@/design-system/components/button";\n\nexport default function Fixture() {\n  return (\n    <Button className="[&_svg]:size-4 [&>span]:mt-2 [&+p]:mt-2 [&~p]:mt-2 [&_[data-slot=icon]]:mt-2 md:[&:hover_svg]:mt-2 *:mt-2" />\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(7);
});

test("reads every class prop of an element", () => {
  const result = lint("no-reach-in-selectors", {
    "src/app/page.tsx":
      'import Button from "@/design-system/components/button";\nexport default function Fixture() {\n  return (\n    <Button class="ml-2" className="[&_svg]:size-4">Save</Button>\n  );\n}\n',
  });

  expect(result["src/app/page.tsx"]).toHaveLength(1);

  expect(result["src/app/page.tsx"]?.join("\n")).toContain(
    "[&_svg]:size-4 on <Button>",
  );
});
