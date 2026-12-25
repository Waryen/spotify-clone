import type { Declaration, ImportedName, Module } from "./code.ts";
import {
  APPLICATION,
  type Component,
  COMPONENTS,
  LIBRARIES,
  PERSON,
  RELATIONS,
  SYSTEM,
  type Target,
  TARGETS
} from "./model.ts";

export interface Box {
  id: string;
  /** What C4 calls it, e.g. "Container". */
  type: string;
  kind: "person" | "system" | "store" | "part" | "module" | "group" | "scope";
  name: string;
  technology?: string;
  description?: string;
  notes?: string[];
  path?: string;
  libraries?: string[];
  /** The names a module exports, shown in its box. */
  declarations?: string[];
  /** Everything a module declares, exported or not. */
  code?: Declaration[];
  /** The diagram it opens. */
  opens?: string;
  /** Not a part of what the diagram describes. */
  isOutside?: boolean;
  children?: Box[];
}

export interface Edge {
  id: string;
  from: string;
  to: string;
  label: string;
  /** Only types go through it: there is nothing left of it when the application runs. */
  isTypeOnly: boolean;
  /** Only in the details: there would be too many lines. */
  isHidden?: boolean;
  /** The imports it stands for. */
  uses: { from: string; to: string; names: string[] }[];
}

export interface Diagram {
  id: string;
  level: 1 | 2 | 3 | 4;
  name: string;
  /** The diagram to go back to. */
  parent?: string;
  /** The box that this diagram shows from the inside. */
  scope?: string;
  boxes: Box[];
  edges: Edge[];
}

const CONTEXT = "context";
const MAX_DECLARATIONS = 10;

/** Where a path of the model covers a module: a longer one is more precise. */
const covers = ({ path }: Component, module: string) =>
  path.endsWith("/*")
    ? module.startsWith(path.slice(0, -1)) && !module.includes("/", path.length - 1)
    : module === path || module.startsWith(`${path}/`);

const getFolder = ({ path }: Component) => path.replace(/\/\*$/, "");

/** Fails with everything to correct in the model, rather than drawing a diagram that is wrong. */
const checkModel = (problems: string[]) => {
  if (problems.length > 0) {
    const list = problems.map((problem) => `  - ${problem}`).join("\n");
    throw new Error(`scripts/c4/model.ts does not match the code any more:\n${list}`);
  }
};

const createEdge = (from: string, to: string): Edge => ({
  id: `${from} > ${to}`,
  from,
  to,
  label: "",
  isTypeOnly: true,
  uses: []
});

/** One edge between two boxes, however many imports there are between them. */
const createEdges = () => {
  const edges = new Map<string, Edge>();
  const get = (from: string, to: string) => {
    const edge = edges.get(`${from} > ${to}`) ?? createEdge(from, to);
    edges.set(edge.id, edge);
    return edge;
  };
  return { get, all: () => [...edges.values()] };
};

/** A default export has no name of its own. */
const getName = ({ original, local }: ImportedName) => (original === "default" ? local : original);

const summarize = (names: string[]) => {
  const [first, second, ...others] = [...new Set(names)];
  if (first === "*") return "all";
  if (others.length === 0) return second ? `${first}, ${second}` : first;
  return `${first}, ${second} +${others.length}`;
};

export const createDiagrams = (code: Map<string, Module>): Diagram[] => {
  const modules = [...code.values()];
  const componentOf = new Map<string, Component>();
  const problems: string[] = [];
  for (const { path } of modules) {
    const component = COMPONENTS.find((component) => covers(component, path));
    if (component) componentOf.set(path, component);
    else problems.push(`${path} belongs to no component: add one to COMPONENTS.`);
  }
  checkModel(problems);

  const modulesOf = (component: Component) =>
    modules.filter(({ path }) => componentOf.get(path) === component);
  const targetsOf = ({ words }: Module) =>
    TARGETS.filter(({ usedBy }) => [...words].some((word) => usedBy.test(word)));

  /** The most used first. */
  const getLibraries = (component: Component) => {
    const counts = new Map<string, number>();
    for (const library of modulesOf(component).flatMap(({ libraries }) => libraries)) {
      counts.set(library, (counts.get(library) ?? 0) + 1);
    }
    return [...counts]
      .sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))
      .map(([library]) => LIBRARIES[library] ?? library);
  };

  // The boxes.

  const person: Box = { ...PERSON, type: "Person", kind: "person", isOutside: true };
  const toTargetBox = ({ id, kind, name, technology, description, notes }: Target): Box => ({
    ...{ id, kind, name, technology, description, notes },
    type: kind === "store" ? "Container" : "External system",
    isOutside: kind === "system"
  });
  const systems = TARGETS.filter(({ kind }) => kind === "system").map(toTargetBox);
  const stores = TARGETS.filter(({ kind }) => kind === "store").map(toTargetBox);
  const system: Box = { ...SYSTEM, type: "Software system", kind: "part", opens: SYSTEM.id };
  const application: Box = {
    ...APPLICATION,
    type: "Container",
    kind: "part",
    path: "src",
    opens: APPLICATION.id
  };
  const toComponentBox = (component: Component): Box => {
    const { id, name, description, notes, path } = component;
    const libraries = getLibraries(component);
    return {
      ...{ id, name, description, notes, path, libraries },
      type: "Component",
      kind: "part",
      technology: libraries.slice(0, 2).join(", ") || "TypeScript",
      opens: id
    };
  };
  const toScope = ({ opens, ...box }: Box, children: Box[]): Box => ({
    ...box,
    id: `${opens}:scope`,
    kind: "scope",
    children
  });

  // C3: the imports between the modules of two components.

  const imports = createEdges();
  for (const module of modules) {
    const from = componentOf.get(module.path)!;
    for (const { path, names } of module.imports) {
      const to = componentOf.get(path)!;
      if (from === to) continue;
      const edge = imports.get(from.id, to.id);
      edge.isTypeOnly &&= names.every(({ isType }) => isType);
      edge.uses.push({ from: module.path, to: path, names: names.map(getName) });
    }
    for (const { id, relation } of targetsOf(module)) {
      const edge = imports.get(from.id, id);
      edge.label = relation;
      edge.isTypeOnly = false;
      edge.uses.push({ from: module.path, to: id, names: [] });
    }
  }
  for (const edge of imports.all()) {
    if (edge.label || edge.isTypeOnly) continue;
    edge.label = RELATIONS[edge.id];
    if (!edge.label) problems.push(`"${edge.id}" has no reason: add it to RELATIONS.`);
  }
  const found = new Set(imports.all().flatMap(({ id, isTypeOnly }) => (isTypeOnly ? [] : [id])));
  for (const id of Object.keys(RELATIONS)) {
    if (!found.has(id)) {
      problems.push(`"${id}" is not in the code: remove it from RELATIONS.`);
    }
  }
  for (const component of COMPONENTS) {
    if (modulesOf(component).length === 0) problems.push(`${component.path} has no module.`);
  }
  for (const { id } of TARGETS) {
    if (!modules.some((module) => targetsOf(module).some((target) => target.id === id))) {
      problems.push(`No module uses "${id}".`);
    }
  }
  const hosts = modules.flatMap(({ path, words }) =>
    [...words].filter((word) => /^https?:\/\//.test(word)).map((word) => ({ path, word }))
  );
  for (const { path, word } of hosts) {
    if (!TARGETS.some(({ usedBy }) => usedBy.test(word))) {
      problems.push(`${path} uses ${word}, which is not in TARGETS.`);
    }
  }
  checkModel(problems);

  // C1 and C2: the same uses, seen from further away.

  const relate = (from: string, to: string, label: string): Edge => ({
    ...createEdge(from, to),
    label,
    isTypeOnly: false
  });
  const usesOf = (from: string, kind: Target["kind"]) =>
    TARGETS.filter((target) => target.kind === kind).map(({ id, relation }) =>
      relate(from, id, relation)
    );

  const context: Diagram = {
    id: CONTEXT,
    level: 1,
    name: "System context",
    boxes: [person, system, ...systems],
    edges: [relate(PERSON.id, SYSTEM.id, PERSON.relation), ...usesOf(SYSTEM.id, "system")]
  };
  const containers: Diagram = {
    id: SYSTEM.id,
    level: 2,
    name: SYSTEM.name,
    parent: CONTEXT,
    scope: `${SYSTEM.id}:scope`,
    boxes: [person, toScope(system, [application, ...stores]), ...systems],
    edges: [
      relate(PERSON.id, APPLICATION.id, PERSON.relation),
      ...usesOf(APPLICATION.id, "store"),
      ...usesOf(APPLICATION.id, "system")
    ]
  };
  const components: Diagram = {
    id: APPLICATION.id,
    level: 3,
    name: APPLICATION.name,
    parent: SYSTEM.id,
    scope: `${APPLICATION.id}:scope`,
    boxes: [
      person,
      toScope(application, COMPONENTS.map(toComponentBox)),
      ...stores.map((store) => ({ ...store, isOutside: true })),
      ...systems
    ],
    edges: [
      relate(PERSON.id, "routes", PERSON.relation),
      ...imports.all().map((edge) => ({ ...edge, isHidden: edge.isTypeOnly }))
    ]
  };

  // C4: the modules of a component, and what is around it.

  const toModuleBox = (folder: string, { path, declarations, libraries }: Module): Box => {
    const exported = declarations.filter(({ isExported }) => isExported);
    const names = exported.map(({ name }) => name);
    const shown = names.length > MAX_DECLARATIONS ? names.slice(0, MAX_DECLARATIONS - 1) : names;
    return {
      id: path,
      type: "Module",
      kind: "module",
      name: path.slice(folder.length + 1) || path.slice(path.lastIndexOf("/") + 1),
      path,
      libraries: libraries.map((library) => LIBRARIES[library] ?? library),
      declarations:
        shown.length < names.length ? [...shown, `+${names.length - shown.length} more`] : shown,
      code: declarations
    };
  };

  const createCodeDiagram = (component: Component): Diagram => {
    const folder = getFolder(component);
    const own = modulesOf(component);
    /** The folder of a module inside of its component, e.g. `atoms`. */
    const groupOf = (path: string) => {
      const [group, file] = path.slice(folder.length + 1).split("/");
      return file && componentOf.get(path) === component ? group : undefined;
    };
    /** Outside of its group, a module is seen as a part of it: there would be too many edges. */
    const endOf = (path: string, other?: string) => {
      const owner = componentOf.get(path)!;
      if (owner !== component) return owner.id;
      const group = groupOf(path);
      return group && !(other && groupOf(other)) ? `${folder}/${group}` : path;
    };

    const edges = createEdges();
    for (const module of modules) {
      const isOwn = own.includes(module);
      for (const { path, names, isReexport } of module.imports) {
        if (!isOwn && componentOf.get(path) !== component) continue;
        const edge = edges.get(endOf(module.path, path), endOf(path, module.path));
        edge.isTypeOnly &&= names.every(({ isType }) => isType);
        edge.uses.push({
          from: module.path,
          to: path,
          names: names.map(getName)
        });
        const summary = summarize(edge.uses.flatMap(({ names }) => names));
        edge.label = isReexport ? `re-exports ${summary}` : summary;
      }
      for (const { id, relation } of isOwn ? targetsOf(module) : []) {
        const edge = edges.get(endOf(module.path), id);
        edge.label = relation;
        edge.isTypeOnly = false;
        edge.uses.push({ from: module.path, to: id, names: [] });
      }
    }

    const groups = [...new Set(own.flatMap(({ path }) => groupOf(path) ?? []))];
    const toBox = (module: Module) => toModuleBox(folder, module);
    const children = [
      ...own.filter(({ path }) => !groupOf(path)).map(toBox),
      ...groups.map((group): Box => ({
        id: `${folder}/${group}`,
        type: "Folder",
        kind: "group",
        name: group,
        path: `${folder}/${group}`,
        children: own
          .filter(({ path }) => groupOf(path) === group)
          .map((module) => ({ ...toBox(module), name: module.path.split("/").at(-1)! }))
      }))
    ];
    const ends = new Set(edges.all().flatMap(({ from, to }) => [from, to]));
    const neighbours = [
      ...COMPONENTS.filter((other) => other !== component).map(toComponentBox),
      ...stores,
      ...systems
    ].filter(({ id }) => ends.has(id));

    return {
      id: component.id,
      level: 4,
      name: component.name,
      parent: APPLICATION.id,
      scope: `${component.id}:scope`,
      boxes: [
        toScope(toComponentBox(component), children),
        ...neighbours.map((box) => ({ ...box, isOutside: true }))
      ],
      edges: edges.all()
    };
  };

  return [context, containers, components, ...COMPONENTS.map(createCodeDiagram)];
};
