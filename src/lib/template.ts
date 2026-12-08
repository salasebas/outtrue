import { nameOf, type Node } from "./ast.ts";
import { type Visitor } from "./ratchet.ts";

/** One piece of a prop's value: `text` when written as a plain string, `expression` when written as code. */
export type ValuePart =
  | { readonly kind: "expression"; readonly node: Node }
  | {
      readonly kind: "text";
      readonly node: Node;
      /** Where the text sits in the file. Undefined when a fix cannot write it back as is, such as `a&amp;b`. */
      readonly range: readonly [number, number] | undefined;
      readonly text: string;
    };

export interface Prop {
  readonly isClass: boolean;
  /** Null when the name is not a plain identifier, such as `xlink:href`. */
  readonly name: string | null;
  readonly node: Node;
  /** The value's parts in order: one in JSX, two in Svelte's `class="px-2 {size}"`. Empty for a prop written without a value, such as `<input hidden>`. */
  readonly value: readonly ValuePart[];
}

export type Child =
  /** A component the code picks while it runs, such as `<svelte:component this={Part}>`, so the markup does not name it. */
  | { readonly kind: "component" }
  | { readonly element: TemplateElement; readonly kind: "element" }
  | { readonly expression: Node; readonly kind: "expression" }
  | { readonly kind: "other" }
  | { readonly kind: "text"; readonly text: string };

/** A tag, read the same way whatever template language wrote it. */
export interface TemplateElement {
  readonly children: () => readonly Child[];
  /** Every prop that sets classes: one in JSX, both `class` and `:class` in Vue. */
  readonly classProps: readonly Prop[];
  /** The tag as written, such as `Select.Item`. Empty when it cannot be read, such as `svg:rect`. */
  readonly name: string;
  /** The opening tag, where reports about the element land. */
  readonly node: Node;
  readonly props: readonly Prop[];
  /** The identifier the name starts with: `Select` for `Select.Item`. */
  readonly root: string | null;
  /** True when a spread may set any prop. */
  readonly spread: boolean;
}

export interface TemplateVisitor {
  element?: (element: TemplateElement) => void;
  elementExit?: (element: TemplateElement) => void;
  prop?: (prop: Prop) => void;
  /** Each place the markup renders or hands on the content its user passes in: `{children}` in JSX, `{@render children()}` or `<slot>` in Svelte. */
  slot?: () => void;
}

export interface Template {
  readonly isClassProp: (node: Node) => boolean;
  /** The top-level statements of the file's script. */
  readonly statements: (program: Node) => Node[];
  /**
   * The whole visitor of a rule: `visit` reads the markup and `script` holds the rule's other handlers.
   * The reader decides how the two run together, so a rule returns this and never spreads it into another visitor.
   * `script` may itself come from `visitor`, as with `classSites`: a selector it already handles runs both handlers, `script`'s first.
   */
  readonly visitor: (visit: TemplateVisitor, script?: Visitor) => Visitor;
}

/** A tag's name with its dots, such as `Select.Item`. Empty when it cannot be read, such as `svg:rect`. */
export function tagName(node: Node | undefined): string {
  return node?.object
    ? `${tagName(node.object)}.${nameOf(node.property) ?? ""}`
    : (nameOf(node) ?? "");
}

export function tagRoot(node: Node | undefined): string | null {
  return node?.object ? tagRoot(node.object) : nameOf(node);
}

/** One visitor that runs them all. A selector that several handle runs each handler, in the order given. */
export function chained(...visitors: Visitor[]): Visitor {
  const joined: Visitor = {};
  for (const visitor of visitors) {
    for (const [selector, handler] of Object.entries(visitor)) {
      const earlier = joined[selector];
      joined[selector] = earlier
        ? (node) => {
            earlier(node);
            handler(node);
          }
        : handler;
    }
  }
  return joined;
}

/** True for `children` and `props.children`, the content a component is given. */
export function isChildren(node: Node | undefined) {
  return (
    (node?.type === "Identifier" && nameOf(node) === "children") ||
    (node?.type === "MemberExpression" && nameOf(node.property) === "children")
  );
}

/** The value when it is one part, as every JSX value is. */
export function wholeValue({ value }: Prop) {
  return value.length === 1 ? value[0] : undefined;
}

export function textProp(element: TemplateElement, name: string) {
  const prop = element.props.find((candidate) => candidate.name === name);
  const value = prop && wholeValue(prop);
  return value?.kind === "text" ? value.text : null;
}
