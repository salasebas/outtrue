import { type Node } from "./ast.ts";
import { type Visitor } from "./ratchet.ts";

/** A prop's value: `text` when written as a plain string, `expression` when written as code. */
export type PropValue =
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
  /** Undefined for a prop written without a value, such as `<input hidden>`. */
  readonly value: PropValue | undefined;
}

export type Child =
  | { readonly element: TemplateElement; readonly kind: "element" }
  | { readonly expression: Node; readonly kind: "expression" }
  | { readonly kind: "other" }
  | { readonly kind: "text"; readonly text: string };

/** A tag, read the same way whatever template language wrote it. */
export interface TemplateElement {
  readonly children: () => readonly Child[];
  readonly classProp: Prop | undefined;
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
  /** Each expression the template embeds, in props and in children. */
  expression?: (expression: Node) => void;
  prop?: (prop: Prop, owner: TemplateElement) => void;
}

export interface Template {
  readonly isClassProp: (node: Node) => boolean;
  readonly visitor: (visit: TemplateVisitor) => Visitor;
}

export function textProp(element: TemplateElement, name: string) {
  const value = element.props.find((prop) => prop.name === name)?.value;
  return value?.kind === "text" ? value.text : null;
}
