import dagre from "@dagrejs/dagre";
import type { Edge, Node } from "@xyflow/react";
import { projectRecords, type Item, type Snapshot } from "./data";

export type DataScope = "entities" | "unassigned" | "structures" | "all" | "business" | "technical";
export const dataKinds = ["Entity", "Data structure", "Storage"];
export type DataNode = Node<{
  item: Item; structure?: Item; fields: DataField[]; records: Item[];
  inspect: (id: string) => void; active: boolean; compact?: boolean;
  ports?: { id: string; type: "source" | "target"; side: "left" | "right" | "top" | "bottom"; offset: number }[];
}, "dataRecord">;
export const relationNames: Record<string, string> = {
  canonical_structure: "Canonical structure", represents: "Represents", uses_type: "Uses type",
  entity: "Entity", structure: "Structure", store: "Physical store", belongs_to: "Owner",
};

export function entityStructures(item: Item, records: Item[]): Item[] {
  if (item.kind === "Data structure") return [item];
  const own = item.record.shape ? [{...item, record: {...item.record, definition: item.record.shape}}] : [];
  return [...own, ...records.filter((record) => record.kind === "Data structure" &&
    (record.id === item.record.canonical_structure || record.record.entity === item.id || records.some((mapping) => mapping.kind === "Storage" && mapping.record.entity === item.id && mapping.record.structure === record.id)))
    .sort((a, b) => Number(b.id === item.record.canonical_structure) - Number(a.id === item.record.canonical_structure) || a.name.localeCompare(b.name))];
}

export function entityStorage(item: Item, records: Item[]): Item[] {
  return records.filter((record) => record.kind === "Storage" &&
    (item.kind === "Entity" ? record.record.entity === item.id : record.record.structure === item.id));
}
// @forge:code
// id: project_data_context
// name: Project Entity Diagram
// description: Render the full data model with field associations, known target multiplicities and
//   standalone structures.
// component: component:dashboard_data_view
// symbol: createDataGraph
// verification:
//   required: []
// @forge:end
/** ERD-style projection; field types establish target multiplicity, not reverse multiplicity or foreign keys. */
export function createDataGraph(snapshot: Snapshot, selection: string, scope: DataScope = "entities", search = "") {
  const records = projectRecords(snapshot);
  const entities = records.filter((item) => item.kind === "Entity");
  const structures = records.filter((item) => item.kind === "Data structure");
  const assigned = new Set(entities.flatMap((entity) => entityStructures(entity, records).map((structure) => structure.id)));
  const unassigned = structures.filter((item) => !assigned.has(item.id));
  const canonical = new Set(entities.map((entry) => entry.record.canonical_structure));
  const business = entities.filter(entry => entry.record.category !== "technical");
  const technical = [...entities.filter(entry => entry.record.category === "technical"), ...unassigned];
  const items = scope === "business" ? business : scope === "technical" ? technical : scope === "all" ? [...entities, ...structures.filter((entry) => !canonical.has(entry.id))] : scope === "entities" ? entities : scope === "structures" ? structures : unassigned;
  let item = items.find((entry) => entry.id === selection) ?? items[0];
  const name = (ref: unknown) => records.find((record) => record.id === ref)?.name ?? String(ref ?? "");
  const visible = items.filter((entry) => [entry.name, entry.description, name(entry.record.owner ?? entry.record.component), ...entityStructures(entry, records).map((record) => record.name)]
    .join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  // Include directly related representations so references never end at hidden cards.
  const diagramItems = [...visible];
  const representation = (entry: Item) => entry.kind === "Data structure" || entry.record.shape ? entry.id : entry.record.canonical_structure;
  const visibleStructures = new Set(visible.map(representation));
  for (const link of snapshot.links.filter((link) => link.relation === "uses_type")) {
    if (!visibleStructures.has(link.from) && !visibleStructures.has(link.to)) continue;
    for (const ref of [link.from, link.to]) {
      const entry = entities.find((entity) => representation(entity) === ref) ?? structures.find((structure) => structure.id === ref);
      if (entry && (!(scope === "business" || scope === "technical") || items.some(item => item.id === entry.id)) && !diagramItems.some((item) => item.id === entry.id)) diagramItems.push(entry);
    }
  }
  // Place connected records together before laying out unrelated records.
  const ordered: Item[] = [];
  const visit = (entry: Item) => {
    if (ordered.includes(entry)) return;
    ordered.push(entry);
    const ref = representation(entry);
    for (const link of snapshot.links.filter((link) => link.relation === "uses_type" && (link.from === ref || link.to === ref))) {
      const neighbour = diagramItems.find((candidate) => representation(candidate) === (link.from === ref ? link.to : link.from));
      if (neighbour) visit(neighbour);
    }
  };
  const hasReferences = (entry: Item) => snapshot.links.some((link) =>
    link.relation === "uses_type" && [link.from, link.to].includes(String(representation(entry))));
  [...diagramItems].sort((a, b) => Number(hasReferences(b)) - Number(hasReferences(a))).forEach(visit);
  diagramItems.splice(0, diagramItems.length, ...ordered);
  item = diagramItems.find((entry) => entry.id === selection) ?? item;
  if (scope === "business" && !selection) {
    const degree = (entry: Item) => snapshot.links.filter(link => link.relation === "uses_type" && [link.from, link.to].includes(String(representation(entry)))).length;
    item = [...diagramItems].sort((a, b) => degree(b) - degree(a) || a.name.localeCompare(b.name))[0];
  }
  const nodes: DataNode[] = diagramItems.map((entry) => {
    const structure = entityStructures(entry, records)[0];
    const fields = structureFields(structure, snapshot);
    const height = scope === "business" ? 94 : 60 + (fields.length ? Math.min(6, fields.length) * 30 + (fields.length > 6 ? 28 : 0) : 48);
    return { id: entry.id, type: "dataRecord", position: { x: 0, y: 0 },
      style: { width: 280, height },
      data: { item: entry, structure, fields, records, inspect: () => {}, active: item?.id === entry.id, compact: scope === "business" } };
  });
  // Balance the grid using card heights, rather than growing a fixed two-column strip.
  // Relationship diagrams retain wider routing lanes; unrelated cards pack more tightly.
  const baseGap = diagramItems.some(hasReferences) ? 180 : 64;
  const averageHeight = nodes.reduce((sum, node) => sum + Number(node.style!.height), 0) / Math.max(1, nodes.length);
  const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length * (averageHeight + 64) / (280 + baseGap))));
  nodes.forEach((node, index) => { node.position.x = index % columns * (280 + baseGap); });
  const edges: Edge[] = [];
  for (const link of snapshot.links.filter((link) => link.relation === "uses_type")) {
    const sources = nodes.filter((node) => node.data.structure?.id === link.from);
    const targets = nodes.filter((node) => node.data.structure?.id === link.to);
    for (const source of sources) for (const target of targets) {
      // A recursive structure is a loop, not a relationship between shared representations.
      if (link.from === link.to && source.id !== target.id) continue;
      const references = source.data.fields.flatMap((field) => [...(field.references ? [{ target: field.references, path: field.name, optional: !field.required, collection: false }] : []), ...fieldReferences(field.type, field.name, !field.required)]).filter((ref) => ref.target === link.to);
      const connections = references.length ? references : [{ target: link.to, path: "Type reference", collection: false, optional: false }];
      for (const reference of connections) {
      const id = `${source.id}:${target.id}:${reference.path}`;
      if (edges.some((edge) => edge.id === id)) continue;
      const loopOffset = source.id === target.id ? 56 + edges.filter((edge) => edge.source === source.id && edge.target === source.id).length * 56 : undefined;
      const sameColumn = source.position.x === target.position.x;
      const sourceSide = sameColumn || source.position.x < target.position.x ? "right" : "left";
      const targetSide = sameColumn || source.position.x > target.position.x ? "right" : "left";
      const sourceHandle = `source-${edges.length}`;
      const targetHandle = `target-${edges.length}`;
      (source.data.ports ??= []).push({ id: sourceHandle, type: "source", side: sourceSide, offset: .5 });
      (target.data.ports ??= []).push({ id: targetHandle, type: "target", side: targetSide, offset: .5 });
      edges.push({ id, source: source.id, target: target.id, sourceHandle, targetHandle, type: "association",
        ariaLabel: `${source.data.item.name} references ${target.data.item.name} through a declared field reference`,
        data: { ...(loopOffset ? { loopOffset } : {}), multiplicity: reference.path === "Type reference" ? undefined : reference.collection ? "0..*" : reference.optional ? "0..1" : "1" },
        label: reference.path, labelStyle: { fill: "var(--muted-foreground)", fontSize: 11 },
        labelBgStyle: { fill: "var(--background)" },
        style: { stroke: "var(--muted-foreground)", strokeWidth: 1.2 } });
      }
    }
  }
  for (const node of nodes) for (const side of ["left", "right"]) {
    const ports = node.data.ports?.filter((port) => port.side === side) ?? [];
    ports.forEach((port, index) => { port.offset = (index + 1) / (ports.length + 1); });
  }
  // Reserve a separate outside lane for every recursive relationship, including its label.
  const loopReach = (node: DataNode) => Math.max(0, ...edges.filter((edge) => edge.source === node.id && edge.target === node.id).map((edge) => Number(edge.data?.loopOffset) + 80));
  const columnGap = Math.max(baseGap, ...nodes.map(loopReach));
  let rowY = 0;
  for (let row = 0; row < nodes.length; row += columns) {
    const rowNodes = nodes.slice(row, row + columns);
    rowNodes.forEach((node, column) => {
      const portCount = Math.max(...["left", "right"].map((side) => node.data.ports?.filter((port) => port.side === side).length ?? 0));
      node.style!.height = Math.max(Number(node.style!.height), (portCount + 1) * 28);
      node.position = { x: column * (280 + columnGap), y: rowY };
    });
    rowY += Math.max(...rowNodes.map((node) => Number(node.style!.height))) + 64;
  }
  if (scope === "business" && nodes.length) {
    // One relationship per entity pair; retain each field mapping for inspection.
    const pairs = new Map<string, Edge>();
    for (const edge of edges) {
      const key = [edge.source, edge.target].sort().join("|");
      const existing = pairs.get(key);
      if (existing) {
        (existing.data!.fields as string[]).push(String(edge.label));
      } else {
        pairs.set(key, { ...edge, id: key, data: { ...edge.data, fields: [String(edge.label)] } });
      }
    }
    edges.splice(0, edges.length, ...pairs.values());
    const layout = new dagre.graphlib.Graph();
    layout.setGraph({ rankdir: "TB", ranksep: 64, nodesep: 28, marginx: 24, marginy: 24 });
    layout.setDefaultEdgeLabel(() => ({}));
    for (const node of nodes) layout.setNode(node.id, { width: 240, height: 94 });
    for (const edge of edges) if (edge.source !== edge.target) layout.setEdge(edge.target, edge.source);
    dagre.layout(layout);
    for (const node of nodes) {
      const point = layout.node(node.id);
      node.position = { x: point.x - 120, y: point.y - 47 };
      node.style!.height = 94;
      node.style!.width = 240;
      node.data.ports = [];
    }
    for (const edge of edges) {
      const source = nodes.find(node => node.id === edge.source)!;
      const target = nodes.find(node => node.id === edge.target)!;
      const forward = source.position.y < target.position.y;
      source.data.ports!.push({ id: edge.sourceHandle!, type: "source", side: forward ? "bottom" : "top", offset: .5 });
      target.data.ports!.push({ id: edge.targetHandle!, type: "target", side: forward ? "top" : "bottom", offset: .5 });
      const highlighted = edge.source === selection || edge.target === selection;
      edge.label = highlighted ? (edge.data!.fields as string[]).join(", ") : undefined;
      edge.data = { ...edge.data, multiplicity: undefined };
      edge.style = { stroke: highlighted ? "var(--primary)" : "var(--muted-foreground)", strokeWidth: highlighted ? 1.6 : 1.2 };
    }
    rowY = Math.max(...nodes.map(node => node.position.y + 94)) + 40;
  }
  const width = Math.max(280, ...nodes.map((node) => node.position.x + Number(node.style!.width) + loopReach(node)));
  const related = item ? [item.id, ...entityStructures(item, records).map((entry) => entry.id), ...entityStorage(item, records).map((entry) => entry.id)] : [];
  return { records, items, item, visible, entities, business, technical, unassigned, nodes, edges, related,
    bounds: { x: -24, y: -24, width: width + 48, height: Math.max(156, rowY - 16) } };
}

export type DataField = { name: string; type: DataType; required: boolean; description?: string; references?: string; constraints?: string[] };
export type DataType = string | { ref?: string; array?: DataType; map?: { key: string; value: DataType }; object?: DataField[]; enum?: (string | number | boolean)[] };

/** Keep nested types readable; resolve references against the same snapshot. */
export function formatDataType(type: DataType, records: Item[]): string {
  if (typeof type === "string") return type;
  if (type.ref) return records.find((item) => item.id === type.ref)?.name ?? type.ref;
  if (type.array) return `List of ${formatDataType(type.array, records)}`;
  if (type.map) return `Map: ${type.map.key} → ${formatDataType(type.map.value, records)}`;
  if (type.enum) return type.enum.map(String).join(" | ");
  if (type.object) return `Object { ${type.object.map((field) => `${field.name}${field.required ? "" : "?"}: ${formatDataType(field.type, records)}`).join(", ")} }`;
  return "Not documented";
}

/** Read reference multiplicity from the field type, never from a field-name convention. */
function fieldReferences(type: DataType, path: string, optional: boolean, collection = false): { target: string; path: string; optional: boolean; collection: boolean }[] {
  if (typeof type === "string") return [];
  if (type.ref) return [{ target: type.ref, path, optional, collection }];
  if (type.array) return fieldReferences(type.array, path, optional, true);
  if (type.map) return fieldReferences(type.map.value, path, optional, true);
  return type.object?.flatMap((field) => [
    ...(field.references ? [{ target: field.references, path: `${path}.${field.name}`, optional: optional || !field.required, collection }] : []),
    ...fieldReferences(field.type, `${path}.${field.name}`, optional || !field.required, collection),
  ]) ?? [];
}

/** Prefer authored fields; document previews remain derived and separate. */
export function structureFields(structure: Item | undefined, snapshot: Snapshot): DataField[] {
  return (structure?.record.definition as {fields?: DataField[]} | undefined)?.fields
    ?? (structure ? snapshot.structure_previews?.[structure.id]?.fields : undefined) ?? [];
}

/** Distinguish a declared empty field list from a shape absent from the snapshot. */
export function dataShapeSummary(structure: Item | undefined, fields: DataField[]): string {
  if (fields.length) return `${fields.length} fields`;
  const definition = structure?.record.definition as {fields?: unknown[]; source?: unknown; document?: unknown} | undefined;
  if (Array.isArray(definition?.fields)) return '0 fields declared';
  if (definition?.source) return 'Fields defined in source';
  if (definition?.document) return 'Fields defined in document';
  return 'Shape not documented';
}
