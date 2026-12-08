export interface Node {
  alternate?: Node;
  arguments?: Node[];
  attributes?: Node[];
  body?: Node[];
  callee?: Node;
  children?: Node[];
  consequent?: Node;
  declaration?: Node;
  declare?: boolean;
  declarations?: Node[];
  elements?: (Node | null)[];
  exported?: Node;
  exportKind?: string;
  expression?: Node;
  expressions?: Node[];
  id?: Node;
  importKind?: string;
  init?: Node;
  key?: Node;
  left?: Node;
  loc?: {
    end: { column: number; line: number };
    start: { column: number; line: number };
  };
  local?: Node;
  name?: Node | string;
  object?: Node;
  openingElement?: Node;
  params?: Node[];
  parent?: Node;
  properties?: Node[];
  property?: Node;
  quasis?: Node[];
  range?: [number, number];
  right?: Node;
  source?: Node;
  specifiers?: Node[];
  type: string;
  typeAnnotation?: Node;
  types?: Node[];
  value?: Node | { cooked?: string | null } | string | number | boolean | null;
}

interface Variable {
  defs: { isVariableDefinition?: boolean; node: Node }[];
}

interface Scope {
  set: Map<string, Variable>;
  upper: Scope | null;
}

export interface Scopes {
  getScope: (node: Node) => Scope;
}

export function valueDefinitionsOf(scopes: Scopes, identifier: Node) {
  const name = nameOf(identifier);
  if (!name) {
    return [];
  }
  for (
    let scope: Scope | null = scopes.getScope(identifier);
    scope;
    scope = scope.upper
  ) {
    const values = (scope.set.get(name)?.defs ?? []).filter(
      ({ isVariableDefinition }) => isVariableDefinition !== false,
    );
    if (values.length > 0) {
      return values.map((definition) => definition.node);
    }
  }
  return [];
}

export function valueNode(node: Node | undefined) {
  const value = node?.value;
  return typeof value === "object" && value !== null && "type" in value
    ? value
    : undefined;
}

export function cookedOf(quasi: Node) {
  const { value } = quasi;
  return typeof value === "object" && value !== null && "cooked" in value
    ? value.cooked
    : undefined;
}

export function nameOf(node: Node | undefined) {
  return typeof node?.name === "string" ? node.name : null;
}

export function declarationsOf(program: Node) {
  return (program.body ?? []).map((statement) =>
    statement.type === "ExportNamedDeclaration"
      ? statement.declaration
      : statement,
  );
}

export function attributeName(node: Node | undefined) {
  return typeof node?.name === "object" ? nameOf(node.name) : null;
}

export const CLASS_ATTRIBUTES = new Set(["class", "className"]);

export function isClassAttribute(node: Node | undefined) {
  return (
    node?.type === "JSXAttribute" &&
    CLASS_ATTRIBUTES.has(attributeName(node) ?? "")
  );
}

export function elementOf(opening: Node) {
  return typeof opening.name === "object" ? opening.name : undefined;
}

export function rootOf(node: Node | undefined): string | null {
  if (node?.type === "JSXMemberExpression") {
    return rootOf(node.object);
  }
  return nameOf(node);
}

export function elementName(node: Node | undefined): string {
  if (node?.type === "JSXMemberExpression") {
    return `${elementName(node.object)}.${nameOf(node.property) ?? ""}`;
  }
  return nameOf(node) ?? "";
}

const TYPE_WRAPPERS = new Set([
  "TSIntersectionType",
  "TSParenthesizedType",
  "TSTypeLiteral",
  "TSUnionType",
]);

const FUNCTIONS = new Set([
  "ArrowFunctionExpression",
  "FunctionDeclaration",
  "FunctionExpression",
]);

export function isPropsMember(member: Node) {
  let holder = member.parent;

  while (holder && TYPE_WRAPPERS.has(holder.type)) {
    holder = holder.parent;
  }

  if (holder?.type === "TSInterfaceBody") {
    holder = holder.parent;
  }

  if (
    holder?.type === "TSInterfaceDeclaration" ||
    holder?.type === "TSTypeAliasDeclaration"
  ) {
    return (nameOf(holder.id) ?? "").endsWith("Props");
  }

  const parameter = holder?.type === "TSTypeAnnotation" ? holder.parent : null;
  const owner = parameter?.parent;

  return (
    owner !== undefined &&
    FUNCTIONS.has(owner.type) &&
    owner.params?.[0] === parameter
  );
}

export function stringAttribute(opening: Node, name: string) {
  const attribute = (opening.attributes ?? []).find(
    (candidate) =>
      candidate.type === "JSXAttribute" && attributeName(candidate) === name,
  );
  const value = valueNode(attribute);
  return value?.type === "Literal" && typeof value.value === "string"
    ? value.value
    : null;
}

export function innerRange(node: Node, text: string) {
  const [start, end] = node.range ?? [];

  return node.type === "Literal" &&
    start !== undefined &&
    end !== undefined &&
    end - start === text.length + 2
    ? ([start + 1, end - 1] as const)
    : undefined;
}
