import { useVerificationExecution } from './verification-mode';
import { executionCounts, recordTestIds } from './test-health';
import { ClipboardList, ListChecks, FlaskConical, Code2, Blocks, Server, Workflow } from 'lucide-react';
import { useMemo, useEffect } from 'react';
import { layoutVerificationOrbit } from './verification-orbit-layout';
import { layoutVerificationTree } from './verification-tree-layout';
import { BaseEdge, type EdgeProps, ReactFlow, ReactFlowProvider, Handle, Position, MarkerType, type NodeProps, type Node, type Edge, useReactFlow, useStore } from '@xyflow/react';
import { Button } from '@/components/ui/button';
import { verificationBranch } from './verification-branch';
import { revealCard } from './diagram-focus';
import { layoutFlow } from './flow-layout';
import type { ContextNode } from './c1-model';
import { FitContext, ViewControls, nodeTypes as contextNodes, edgeTypes } from './c1-page';
import { createContainerGraph, createComponentGraph } from './c1-model';
import { verificationLevelsModel, type TraceGraph } from './verification-levels';
import type { Item, Snapshot } from './data';

type CardNode = Node<{label: string; detail: string; ref: string; selected: boolean; inspect: (id: string) => void}, 'trace'>;
function TraceCard({data}: NodeProps<CardNode>) {
  const Icon = data.ref.startsWith('requirement:') ? ClipboardList : data.ref.startsWith('criterion:') ? ListChecks : data.ref.startsWith('test_case:') ? FlaskConical : data.ref.startsWith('component:') ? Blocks : data.ref.startsWith('container:') ? Server : Code2;
  return <><Handle type="target" position={Position.Left} className="opacity-0"/><button data-record-ref={data.ref} aria-label={`Inspect ${data.label}`} aria-pressed={data.selected} onClick={() => data.inspect(data.ref)} className={`verification-trace-card context-record nodrag nopan flex h-full w-full flex-col justify-center gap-2 rounded-md border bg-background p-4 text-left ${data.selected ? 'border-primary' : ''}`}><span className="flex items-center gap-3"><Icon aria-hidden className="size-4 shrink-0 text-muted-foreground"/><span className="line-clamp-3 text-sm font-normal">{data.label}</span></span><span className="text-xs text-muted-foreground">{data.detail}</span></button><Handle type="source" position={Position.Right} className="opacity-0"/></>;
}
function RevealVerification({selection, nodes}: {selection: string; nodes: Node[]}) {
  const {getViewport, setViewport, viewportInitialized} = useReactFlow();
  const width = useStore(state => state.width);
  const height = useStore(state => state.height);
  const node = nodes.find(node => node.id === selection || node.data.ref === selection);
  const parent = nodes.find(parent => parent.id === node?.parentId);
  const x = (node?.position.x ?? 0) + (parent?.position.x ?? 0);
  const y = (node?.position.y ?? 0) + (parent?.position.y ?? 0);
  const cardWidth = Number(node?.style?.width ?? 200);
  const cardHeight = Number(node?.style?.height ?? 100);
  useEffect(() => {
    if (!node || !viewportInitialized || !width || !height) return;
    const timer = window.setTimeout(() => {
      const viewport = getViewport();
      const next = revealCard({x, y, width: cardWidth, height: cardHeight}, viewport, width, height);
      if (next) void setViewport(next, {duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320});
    }, 520);
    return () => clearTimeout(timer);
  }, [selection, !!node, x, y, cardWidth, cardHeight, viewportInitialized, width, height, getViewport, setViewport]);
  return null;
}
function VerificationContainer(props: NodeProps<Node<ContextNode['data'] & {openVerification?: () => void}, 'context' | 'boundary'>>) {
  const Record = contextNodes.context;
  const open = props.data.openVerification as (() => void) | undefined;
  return <><Record {...props}/>{open && <Button variant="outline" size="icon" className="nodrag nopan absolute right-2 top-2 size-7 bg-background" aria-label={`Explore component flows in ${props.data.item.name}`} title="Explore component flows" onClick={event => { event.stopPropagation(); open(); }}><Workflow className="size-4"/></Button>}</>;
}
function TreeRouteEdge({id, data, style, markerEnd}: EdgeProps) {
  const route = data?.route as {x: number; y: number}[];
  const path = route.map((point, index) => `${index ? 'L' : 'M'}${point.x} ${point.y}`).join(' ');
  return <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd}/>;
}
const verificationEdgeTypes = {...edgeTypes, treeRoute: TreeRouteEdge};
function SystemCore({data}: NodeProps<Node<{label: string}, 'systemCore'>>) {
  return <div role="group" aria-label={`System: ${data.label}`} className="pointer-events-none h-full w-full rounded-xl border-2 border-dashed border-muted-foreground/40 bg-muted/10 p-5"><span className="text-sm font-medium text-muted-foreground">{data.label} · System core</span></div>;
}
const nodeTypes = {...contextNodes, context: VerificationContainer, trace: TraceCard, systemCore: SystemCore};
const ready = () => {};
const testStyle = {stroke: 'var(--primary)', strokeWidth: 1.4, strokeDasharray: '4 4'};

// @forge:code
// id: render_verification_trace
// name: Render Verification Trace
// component: component:dashboard_testing_view
// description: Render requirements and ownership maps or reuse architecture flow geometry with explicit step-to-test extensions.
// symbol: VerificationGraph
// @forge:end
export function VerificationGraph({graph, selection, inspect, snapshot, flow, componentContainerId, systemLabel, expandableContainers = [], openContainerFlow, showArchitecture = false, compact = false}: {graph: TraceGraph; selection: string; inspect: (id: string) => void; snapshot?: Snapshot; flow?: Item; componentContainerId?: string; systemLabel?: string; expandableContainers?: string[]; openContainerFlow?: (id: string) => void; showArchitecture?: boolean; compact?: boolean}) {
  const showExecution = useVerificationExecution();
  const geometry = useMemo(() => {
    let nodes: Node[] = [], edges: Edge[] = [];
    if (snapshot && (flow || componentContainerId)) {
      const model = verificationLevelsModel(snapshot);
      const base = componentContainerId ? createComponentGraph(snapshot, componentContainerId, flow?.id) : flow?.record.level === 'component' ? createComponentGraph(snapshot, String(flow.record.scope), flow.id) : createContainerGraph(snapshot, flow!.id);
      const participants = new Set(model.steps(flow).map(step => step.record.performs));
      nodes = base.nodes.filter(node => showArchitecture || participants.has(node.id));
      edges = base.edges.filter(edge => nodes.some(node => node.id === edge.source) && nodes.some(node => node.id === edge.target));
      if (!showArchitecture) {
        nodes = nodes.map((node, index) => ({...node, parentId: 'verification-layout', extent: undefined, position: {x: index % 2 * 320, y: Math.floor(index / 2) * 180}}));
        layoutFlow(nodes as ContextNode[], edges);
        nodes.forEach(node => { node.parentId = undefined; });
      }
      const right = Math.max(0, ...nodes.map(node => node.position.x + Number(node.style?.width ?? 240)));
      const bottom = Math.max(0, ...nodes.map(node => node.position.y + Number(node.style?.height ?? 100)));
      const testNodes = new Map<string, string>();
      let testIndex = 0;
      for (const [index, step] of model.steps(flow).entries()) {
        const source = nodes.find(node => node.id === step.record.performs);
        if (!source) continue;
        for (const test of model.testsForScope(step.id)) {
          const id = `${step.id}:${test.id}`;
          const handle = `verification-${index}-${test.id}`;
          source.data = {...source.data, ports: [...(source.data.ports as object[] ?? []), {id: handle, type: 'source', side: 'right', offset: .5}]};
          let target = testNodes.get(test.id);
          if (!target) {
            target = `test:${test.id}`;
            testNodes.set(test.id, target);
            const slot = testIndex++;
            nodes.push({id: target, type: 'trace', position: showArchitecture ? {x: right + 180, y: slot * 132} : {x: 40 + slot % 2 * 280, y: bottom + 140 + Math.floor(slot / 2) * 132}, style: {width: 240, height: 100}, data: {label: test.name, detail: 'Mapped test', ref: test.id}});
          }
          edges.push({id, source: source.id, sourceHandle: handle, target, type: 'smoothstep', label: `Step ${index + 1} test`, style: testStyle});
        }
      }
      for (const node of nodes) {
        const ports = node.data.ports as {id: string; side: string; offset: number}[] | undefined;
        const testPorts = ports?.filter(port => port.id.startsWith('verification-')) ?? [];
        testPorts.forEach((port, index) => { port.side = 'bottom'; port.offset = (index + 1) / (testPorts.length + 1); });
      }
    } else {
      const orbit = graph.nodes.some(node => node.ref.startsWith('container:')) ? layoutVerificationOrbit(graph) : undefined;
      const tree = orbit ?? layoutVerificationTree(graph);
      nodes = tree.nodes.map(node => ({id: node.id, type: 'trace', position: node.position, style: {width: 200, height: 100}, data: {...node}}));
      if (orbit) nodes.unshift({id: 'verification-system-core', type: 'systemCore', position: {x: orbit.boundary.x, y: orbit.boundary.y}, style: {width: orbit.boundary.width, height: orbit.boundary.height, zIndex: -1, pointerEvents: 'none'}, selectable: false, data: {label: systemLabel ?? 'System'}});
      edges = tree.edges.map((edge, index) => ({...edge, id: String(index), type: edge.route ? 'treeRoute' : 'step', data: edge.route ? {route: edge.route} : undefined, animated: true, style: {stroke: 'var(--muted-foreground)', strokeWidth: 1.2, strokeDasharray: '5 7'}, markerEnd: {type: MarkerType.ArrowClosed, width: 16, height: 16, color: 'var(--muted-foreground)'}}));
    }
    // Include routed arrows as well as cards; some routes extend beyond the nodes.
    const points = [
      ...nodes.flatMap(node => [node.position, {x: node.position.x + Number(node.style?.width ?? 240), y: node.position.y + Number(node.style?.height ?? 100)}]),
      ...edges.flatMap(edge => (edge.data?.route as {x: number; y: number}[] | undefined) ?? []),
    ];
    const x = Math.min(0, ...points.map(point => point.x)) - 24;
    const y = Math.min(0, ...points.map(point => point.y)) - 24;
    const bounds = {x, y, width: Math.max(1, ...points.map(point => point.x)) - x + 24, height: Math.max(1, ...points.map(point => point.y)) - y + 24};
    return {nodes, edges, bounds};
  }, [graph, snapshot, flow, componentContainerId, showArchitecture, systemLabel]);
  const renderedTree = {nodes: geometry.nodes.map(node => ({id: node.id, ref: String(node.data.ref), label: '', detail: ''})), edges: geometry.edges.map(edge => ({source: edge.source, target: edge.target}))};
  const selectedInstances = !flow && !componentContainerId ? renderedTree.nodes.filter(node => node.ref === selection) : [];
  const branch = selectedInstances.length > 0;
  const highlighted = new Set(selectedInstances.flatMap(node => verificationBranch(renderedTree, node.id).nodes.map(child => child.id)));
  const branchNodes = geometry.nodes.filter(node => highlighted.has(node.id));
  const focusBounds = branchNodes.length ? (() => {
    const x = Math.min(...branchNodes.map(node => node.position.x)) - 24;
    const y = Math.min(...branchNodes.map(node => node.position.y)) - 24;
    return {x, y,
      width: Math.max(...branchNodes.map(node => node.position.x + Number(node.style?.width ?? 200))) - x + 24,
      height: Math.max(...branchNodes.map(node => node.position.y + Number(node.style?.height ?? 100))) - y + 24};
  })() : geometry.bounds;
  const verification = snapshot ? verificationLevelsModel(snapshot) : undefined;
  const executionLabel = (ref: string) => {
    if (!showExecution || !snapshot || !verification) return '';
    const ids = recordTestIds(verification, ref);
    const counts = executionCounts(snapshot, ids);
    return counts.records.length ? ` · ${counts.failed ? `${counts.failed} failed` : `${counts.passed} passed`}${counts.stale ? ' (stale)' : ''}` : '';
  };
  const nodes = geometry.nodes.map(node => ({...node, className: branch && node.type !== 'systemCore' ? highlighted.has(node.id) ? 'verification-branch-highlight' : 'verification-branch-muted' : undefined, data: {...node.data, detail: `${node.data.detail ?? ''}${executionLabel(String(node.data.ref ?? node.id))}`, inspect, openVerification: expandableContainers.includes(node.id) ? () => openContainerFlow?.(node.id) : undefined, selected: selection === node.data.ref, active: selection === node.id, openEnding: (number: number) => { if (flow) inspect(`${flow.id}/step:${(flow.record.steps as {id: string}[])[number - 1]?.id}`); }}}));
  const edges: Edge[] = geometry.edges.map(edge => ({...edge, style: {...edge.style, ...(branch ? highlighted.has(edge.source) && highlighted.has(edge.target) ? {stroke: 'var(--primary)', strokeWidth: 2} : {opacity: .25} : {})}, data: {...edge.data, openFlow: () => { if (flow && edge.data?.sourceStep) inspect(`${flow.id}/step:${edge.data.sourceStep}`); }}}));
  return <div className="c1-canvas h-full min-w-0"><ReactFlowProvider><ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={verificationEdgeTypes} nodesDraggable={false} nodesConnectable={false} minZoom={.03} maxZoom={1.6} proOptions={{hideAttribution: true}} onPaneClick={() => inspect('')} onEdgeClick={(_,edge) => { if (flow && edge.data?.sourceStep) inspect(`${flow.id}/step:${edge.data.sourceStep}`); }}><FitContext bounds={focusBounds} frameKey={JSON.stringify([flow?.id ?? graph.nodes.map(node => node.id), focusBounds, branch ? selection : null])} onReady={ready} minZoom={branch ? .03 : compact ? .1 : flow ? .4 : graph.nodes.some(node => node.ref.startsWith('container:')) ? .1 : .55}/>{!branch && <RevealVerification selection={selection} nodes={nodes}/> } <ViewControls bounds={geometry.bounds}/></ReactFlow></ReactFlowProvider></div>;
}
