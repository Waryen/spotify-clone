import ELK, { type ElkExtendedEdge, type ElkNode } from "elkjs";

import type { Box, Diagram, Edge } from "./diagrams.ts";

interface Rectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}
export type PlacedBox = Omit<Box, "children"> & Rectangle & { children?: PlacedBox[] };
export type PlacedEdge = Edge & { points?: [number, number][]; labelBox?: Rectangle };
export type PlacedDiagram = Omit<Diagram, "boxes" | "edges"> & {
  boxes: PlacedBox[];
  edges: PlacedEdge[];
};

// The sizes of the texts in template.html, estimated: no browser measures them here.
const BOX_WIDTH = 280;
const LINE = 18;
const DESCRIPTION_COLUMNS = 38;
const LABEL_COLUMNS = 24;
const LABEL_CHARACTER = 6.4;
const DECLARATION_CHARACTER = 7.3;

const countLines = (text: string, columns: number) => {
  let lines = 1;
  let used = 0;
  for (const { length } of text.split(" ")) {
    if (used > 0 && used + 1 + length > columns) {
      lines++;
      used = 0;
    }
    used += length + (used > 0 ? 1 : 0);
  }
  return lines;
};

const getSize = ({ name, description, declarations = [] }: Box) => {
  const longest = Math.max(name.length + 2, ...declarations.map((text) => text.length));
  return {
    width: description ? BOX_WIDTH : Math.max(170, Math.ceil(longest * DECLARATION_CHARACTER) + 40),
    height:
      70 +
      (description ? countLines(description, DESCRIPTION_COLUMNS) * LINE + 4 : 0) +
      (declarations.length > 0 ? declarations.length * LINE + 12 : 0)
  };
};

const getLabel = (text: string) => {
  const lines = countLines(text, LABEL_COLUMNS);
  const columns = lines > 1 ? LABEL_COLUMNS : text.length;
  const layoutOptions = { "elk.edgeLabels.inline": "true" };
  return {
    text,
    layoutOptions,
    width: Math.ceil(columns * LABEL_CHARACTER) + 14,
    height: lines * 15 + 6
  };
};

const toElk = (box: Box): ElkNode =>
  box.children
    ? {
        id: box.id,
        children: box.children.map(toElk),
        layoutOptions: { "elk.padding": "[top=56,left=28,bottom=28,right=28]" }
      }
    : { id: box.id, ...getSize(box) };

const round = Math.round;
const toRectangle = ({ x = 0, y = 0, width = 0, height = 0 }: Partial<Rectangle>): Rectangle => ({
  x: round(x),
  y: round(y),
  width: round(width),
  height: round(height)
});

const layOut = ({ boxes, edges }: Diagram, direction: "DOWN" | "RIGHT") =>
  new ELK().layout({
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": direction,
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.json.shapeCoords": "ROOT",
      "elk.json.edgeCoords": "ROOT",
      "elk.spacing.nodeNode": "36",
      "elk.spacing.edgeNode": "20",
      "elk.spacing.edgeEdge": "14",
      "elk.layered.spacing.nodeNodeBetweenLayers": "36",
      "elk.layered.spacing.edgeNodeBetweenLayers": "16",
      "elk.layered.spacing.edgeEdgeBetweenLayers": "14",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX"
    },
    children: boxes.map(toElk),
    edges: edges
      .filter(({ isHidden }) => !isHidden)
      .map(({ id, from, to, label }): ElkExtendedEdge => ({
        id,
        sources: [from],
        targets: [to],
        labels: label ? [getLabel(label)] : []
      }))
  });

/** How large a diagram looks on the canvas of a laptop, once all of it is shown. */
const getScale = ({ width = 1, height = 1 }: ElkNode) => Math.min(1100 / width, 720 / height);

/** Gives every box and edge of a diagram its place. The same diagram always gets the same one. */
export const placeDiagram = async (diagram: Diagram): Promise<PlacedDiagram> => {
  const { boxes, edges } = diagram;
  const [right, down] = await Promise.all([layOut(diagram, "RIGHT"), layOut(diagram, "DOWN")]);
  const graph = getScale(down) > getScale(right) ? down : right;
  const lines = new Map(graph.edges!.map((line) => [line.id, line]));

  const placeBox = (box: Box, node: ElkNode): PlacedBox => ({
    ...box,
    ...toRectangle(node),
    children: box.children?.map((child, i) => placeBox(child, node.children![i]))
  });
  return {
    ...diagram,
    boxes: boxes.map((box, i) => placeBox(box, graph.children![i])),
    edges: edges.map((edge) => {
      const line = lines.get(edge.id);
      if (!line) return edge;
      const { sections = [], labels = [] } = line;
      const points = sections.flatMap(({ startPoint, bendPoints = [], endPoint }) =>
        [startPoint, ...bendPoints, endPoint].map(({ x, y }): [number, number] => [
          round(x),
          round(y)
        ])
      );
      return { ...edge, points, labelBox: labels[0] && toRectangle(labels[0]) };
    })
  };
};
