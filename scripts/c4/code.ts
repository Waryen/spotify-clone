import { globSync, readFileSync } from "node:fs";
import { posix } from "node:path";

import ts from "typescript";

export interface Declaration {
  name: string;
  /** What it is in the vocabulary of the project, e.g. a hook or a saga. */
  kind: string;
  isExported: boolean;
  isDefault?: boolean;
  doc?: string;
}

export interface ImportedName {
  /** In the module that exports it: `default` for its default export, `*` for all of them. */
  original: string;
  /** In the module that imports it. */
  local: string;
  /** Not there when the application runs. */
  isType: boolean;
}

/** An import, or a re-export, of a module of the application. */
export interface Import {
  path: string;
  names: ImportedName[];
  isReexport: boolean;
}

export interface Module {
  path: string;
  declarations: Declaration[];
  imports: Import[];
  /** The npm packages it uses when it runs. */
  libraries: string[];
  /** Its identifiers and texts, to find which systems it uses. */
  words: Set<string>;
}

const ROOT = "src";
/** The types of Vite, and the mocks of the end-to-end tests: not parts of the application. */
const IGNORED = ["src/**/*.d.ts", "src/testing/**"];

const getDoc = (node: ts.Node) => {
  const [comment] = ts.getJSDocCommentsAndTags(node).filter(ts.isJSDoc);
  return ts.getTextOfJSDocComment(comment?.comment)?.replace(/\s+/g, " ").trim() || undefined;
};

const getValueKind = (name: string, value: ts.Expression | undefined, isTsx: boolean) => {
  if (/^use[A-Z]/.test(name)) return "hook";
  if (value && /^create(File|Root)Route\b/.test(value.getText())) return "route";
  if (isTsx && /^[A-Z].*[a-z]/.test(name)) return "component";
  if (value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value))) return "function";
  return "const";
};

/** The actions of a slice are documented where its reducers are. */
const getReducerDocs = (source: ts.SourceFile) => {
  const docs = new Map<string, string | undefined>();
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name)) {
      docs.set(node.name.text, docs.get(node.name.text) ?? getDoc(node));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return docs;
};

const getDeclarations = (source: ts.SourceFile): Declaration[] => {
  const isTsx = source.fileName.endsWith(".tsx");
  const reducerDocs = getReducerDocs(source);

  return source.statements.flatMap((statement): Declaration[] => {
    const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined;
    const has = (kind: ts.SyntaxKind) => modifiers?.some((modifier) => modifier.kind === kind);
    const isExported = has(ts.SyntaxKind.ExportKeyword) === true;
    const doc = getDoc(statement);

    if (ts.isVariableStatement(statement)) {
      return statement.declarationList.declarations.flatMap(({ name, initializer }) => {
        if (ts.isIdentifier(name)) {
          const kind = getValueKind(name.text, initializer, isTsx);
          return [{ name: name.text, kind, isExported, doc }];
        }
        const kind = initializer?.getText().endsWith(".actions") ? "action" : "const";
        return [...name.elements].filter(ts.isBindingElement).map((element) => {
          const local = element.name.getText();
          return { name: local, kind, isExported, doc: doc ?? reducerDocs.get(local) };
        });
      });
    }
    if (ts.isFunctionDeclaration(statement)) {
      const kind = statement.asteriskToken ? "saga" : "function";
      const isDefault = has(ts.SyntaxKind.DefaultKeyword);
      return [{ name: statement.name?.text ?? "default", kind, isExported, isDefault, doc }];
    }
    if (ts.isClassDeclaration(statement)) {
      return [{ name: statement.name?.text ?? "default", kind: "class", isExported, doc }];
    }
    if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
      return [{ name: statement.name.text, kind: "type", isExported, doc }];
    }
    if (ts.isExportAssignment(statement)) {
      const isReducer = statement.expression.getText().endsWith(".reducer");
      const kind = isReducer ? "reducer" : "const";
      return [{ name: isReducer ? kind : "default", kind, isExported: true, isDefault: true, doc }];
    }
    return [];
  });
};

/** The path of a module of the application, or undefined for a library. */
const resolve = (specifier: string, from: string, paths: Set<string>) => {
  if (!/^(\.|@\/)/.test(specifier)) return undefined;
  const base = specifier.startsWith("@/")
    ? posix.join(ROOT, specifier.slice(2))
    : posix.join(posix.dirname(from), specifier);
  const path = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((path) => paths.has(path));
  if (!path) throw new Error(`${from} imports ${specifier}, which is not a module of the diagram.`);
  return path;
};

const getPackage = (specifier: string) =>
  specifier.split("/", specifier.startsWith("@") ? 2 : 1).join("/");

const getImportedNames = (
  statement: ts.ImportDeclaration | ts.ExportDeclaration
): ImportedName[] => {
  const isExport = ts.isExportDeclaration(statement);
  const clause = isExport ? statement : statement.importClause;
  const bindings = isExport ? statement.exportClause : statement.importClause?.namedBindings;
  const isType = clause?.isTypeOnly === true;

  const names: ImportedName[] = [];
  if (!isExport && statement.importClause?.name) {
    names.push({ original: "default", local: statement.importClause.name.text, isType });
  }
  if (bindings && (ts.isNamedImports(bindings) || ts.isNamedExports(bindings))) {
    for (const { name, propertyName, isTypeOnly } of bindings.elements) {
      const original = (propertyName ?? name).text;
      names.push({ original, local: name.text, isType: isType || isTypeOnly });
    }
  } else if (bindings || isExport) {
    names.push({ original: "*", local: "*", isType });
  }
  return names;
};

const parse = (path: string, paths: Set<string>): Module => {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    true
  );
  const imports: Import[] = [];
  const libraries = new Set<string>();

  for (const statement of source.statements) {
    const isReexport = ts.isExportDeclaration(statement);
    if (!isReexport && !ts.isImportDeclaration(statement)) continue;
    if (!statement.moduleSpecifier || !ts.isStringLiteral(statement.moduleSpecifier)) continue;

    const specifier = statement.moduleSpecifier.text;
    const names = getImportedNames(statement);
    const target = resolve(specifier, path, paths);
    if (target) imports.push({ path: target, names, isReexport });
    else if (names.some(({ isType }) => !isType)) libraries.add(getPackage(specifier));
  }

  const words = new Set<string>();
  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node) || ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) {
      words.add(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);

  return { path, declarations: getDeclarations(source), imports, libraries: [...libraries], words };
};

/** What a module re-exports counts as its own: it is its public API. */
const getReexports = ({ imports }: Module, modules: Map<string, Module>) =>
  imports
    .filter(({ isReexport }) => isReexport)
    .flatMap(({ path, names }) => {
      const exported = modules.get(path)!.declarations.filter(({ isExported }) => isExported);
      return names.flatMap(({ original, local }) =>
        original === "*"
          ? exported
          : exported
              .filter(({ name, isDefault }) =>
                original === "default" ? isDefault : name === original
              )
              .map((declaration) => ({ ...declaration, name: local, isDefault: false }))
      );
    });

/** Every module of the application, by path. */
export const readCode = () => {
  const files = globSync(`${ROOT}/**/*.{ts,tsx}`, { exclude: IGNORED });
  const paths = new Set(files.map((path) => path.replaceAll("\\", "/")).sort());
  const modules = new Map([...paths].map((path) => [path, parse(path, paths)]));
  for (const module of modules.values()) {
    module.declarations.push(...getReexports(module, modules));
  }
  return modules;
};
