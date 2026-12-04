import { useEffect, useMemo, useRef, type RefObject } from "react";
import { Background, ReactFlow, getViewportForBounds, useNodesInitialized, useReactFlow,  type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Server, Globe, Database, Cog, AppWindow } from "lucide-react";
import { checkedAgo } from "./observation-controls";
import type { Snapshot } from "./data";
import { deploymentHealth, deploymentModel, type DeploymentTarget } from "./deployment-model";
import { ViewControls } from "./c1-page";

export function deploymentStatus(target: DeploymentTarget): { label: string; color: string } {
  const observation = target.lastCheck ?? target.check;
  if (observation) return {label: observation.health === "healthy" ? "Healthy at last check" : observation.health === "unhealthy" ? "Failed at last check" : "Unknown at last check", color: target.check?.health === "unknown" ? "#737373" : observation.health === "healthy" ? "#16a34a" : observation.health === "unhealthy" ? "#dc2626" : "#737373"};
  if (target.container.kind === "External system") return {label: "No observation recorded", color: "#737373"};
  if (target.latest?.action === "deploy" && target.latest.state === "failed") return {label: "Deployment failed", color: "#dc2626"};
  if (target.latest?.state === "running") return {label: "Starting · last recorded", color: "#d97706"};
  if (deploymentHealth(target) === "Observation stale") return {label: "Observation stale", color: "#737373"};
  if (target.check?.health === "healthy") return {label: deploymentHealth(target), color: "#16a34a"};
  if (target.check?.health === "unhealthy") return {label: deploymentHealth(target), color: "#dc2626"};
  return {label: target.environment ? "No observation recorded" : "No environment declared", color: "#737373"};
}

type DeploymentNode = Node<{ target: DeploymentTarget; inspect: (id: string) => void; active: boolean }, "deployment">;
function TargetNode({data}: NodeProps<DeploymentNode>) {
  const status = deploymentStatus(data.target);
  const observation = data.target.lastCheck ?? data.target.check;
  const external = data.target.container.kind === "External system";
  const kind = data.target.container.record.kind;
  const Icon = external ? Globe : kind === "database" ? Database : kind === "background_worker" ? Cog : kind === "application" ? Server : AppWindow;
  return <button aria-label={`Inspect ${data.target.container.name}${data.target.environment ? ` in ${data.target.environment}` : " deployment"}`} aria-pressed={data.active} onClick={() => data.inspect(data.target.id)} className={`h-full w-full rounded-md border bg-background p-3 text-left shadow-sm ${external ? "border-dashed" : ""}`} style={{borderColor: status.color, boxShadow: data.active ? `0 0 0 2px ${status.color}` : undefined}}>
    <div className="flex items-start gap-2 text-sm font-medium"><Icon className="mt-0.5 size-4 shrink-0" /><span className="line-clamp-2">{data.target.container.name}</span></div>
    <p className="mt-2 truncate text-xs text-muted-foreground">{data.target.platform ?? data.target.container.kind}</p>
    <p className="mt-2 flex items-center gap-1.5 text-[11px]"><span className="size-2 shrink-0 rounded-full" style={{background:status.color}} />{status.label}</p>
    {observation && <p className="mt-1 text-[10px] text-muted-foreground" title={observation.checked_at}>{checkedAgo(observation.checked_at, Date.now())} {observation.expires_at ? `· ${Date.parse(observation.expires_at) <= Date.now() ? "Stale" : "Fresh"}` : ""}</p>}
  </button>;
}
function Boundary({data}: NodeProps) {
  return <div className="h-full w-full rounded-lg border border-dashed bg-muted/10"><p className="px-4 py-3 text-sm font-medium">{String(data.label)}</p></div>;
}
const nodeTypes = {deployment: TargetNode, boundary: Boundary};

// @forge:code
// id: project_deployment_graph
// name: Project Deployment Graph
// description: Group internal deployment targets within a system boundary and external dependencies alongside it, using architecture icons and recorded health status.
// component: component:dashboard_deployments_view
// symbol: deploymentGraph
// @forge:end
export function deploymentGraph(snapshot: Snapshot, environment: string) {
  const model = deploymentModel(snapshot);
  const tools: DeploymentTarget[] = model.tools.map(container => ({id:container.id,container,environment:null,platform:"On-demand tool"}));
  const targets = [...model.targets,...tools].filter(target => environment === "all" || (environment === "unassigned" ? !target.environment : `env:${target.environment}` === environment));
  // Fixed layout dimensions must be node metadata too: controlled rerenders reset
  // React Flow measurements, and unchanged CSS sizes may not trigger ResizeObserver.
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  let offset = 0;
  for (const env of [...new Set(targets.map(target => target.environment))]) {
    const members = targets.filter(target => target.environment === env);
    const involved = new Set(members.map(target => target.container.id));
    const external = new Set<string>();
    for (const flow of model.records.filter(record => record.kind === "Flow" && record.record.level === "container")) {
      const steps = model.records.filter(record => record.kind === "step" && record.parent === flow.id);
      if (steps.some(step => involved.has(String(step.record.performs)))) {
        for (const step of steps) if (String(step.record.performs).startsWith("external_system:")) external.add(String(step.record.performs));
      }
    }
    for (const ref of external) {
      const item = model.records.find(record => record.id === ref);
      if (item) members.push({id:`${env ?? "undeclared"}:${ref}`,container:item,environment:env,platform:"External dependency"});
    }
    members.sort((a,b) => a.container.name.localeCompare(b.container.name) || a.id.localeCompare(b.id));
    const internal = members.filter(target => target.container.kind !== "External system");
    const dependencies = members.filter(target => target.container.kind === "External system");
    const columns = Math.min(2, Math.ceil(Math.sqrt(internal.length)));
    const rows = Math.ceil(internal.length / columns);
    const width = columns * 230 + (columns - 1) * 24 + 56;
    const height = rows * 132 + (rows - 1) * 24 + 84;
    const boundary = `environment:${env ?? "undeclared"}`;
    const system = model.records.find(record => record.kind === "System");
    nodes.push({id:boundary,type:"boundary",position:{x:offset,y:0},width,height,style:{width,height},data:{label:`${system?.name ?? "System"} · ${env ?? "Environment not declared"}`},selectable:false,draggable:false});
    for (const [index, target] of internal.entries()) {
      nodes.push({id:target.id,type:"deployment",parentId:boundary,extent:"parent",position:{x:28 + (index % columns) * 254,y:56 + Math.floor(index / columns) * 156},width:230,height:132,style:{width:230,height:132},data:{target,active:false,inspect:()=>{}}});
    }
    for (const [index, target] of dependencies.entries()) {
      nodes.push({id:target.id,type:"deployment",position:{x:offset + width + 40,y:56 + index * 156},width:230,height:132,style:{width:230,height:132},data:{target,active:false,inspect:()=>{}}});
    }
    offset += width + (dependencies.length ? 270 : 0) + 60;
  }
  return {nodes,edges,targets:nodes.filter(node => node.type === "deployment").map(node => node.data.target as DeploymentTarget)};
}

export function DeploymentGraph({snapshot,environment,selection,select}: {snapshot:Snapshot;environment:string;selection:string;select:(id:string)=>void}) {
  const pane = useRef<HTMLDivElement>(null);
  const graph = useMemo(()=>deploymentGraph(snapshot,environment), [snapshot,environment]);
  const current = new Map(deploymentModel(snapshot).targets.map(target=>[target.id,target]));
  const bounds = {x:0,y:0,width:Math.max(1,...graph.nodes.filter(node=>!node.parentId).map(node=>node.position.x+Number(node.style?.width ?? 0))),height:Math.max(1,...graph.nodes.filter(node=>!node.parentId).map(node=>node.position.y+Number(node.style?.height ?? 0)))};
  const nodes = graph.nodes.map(node => node.type === "deployment" ? {...node,data:{...node.data,target:current.get(node.id) ?? node.data.target,active:node.id===selection,inspect:select}} : node);
  return <div ref={pane} aria-label="Deployment graph" className="relative min-h-[520px] flex-1 lg:min-h-0">
    <div className="absolute inset-0"><ReactFlow key={environment} nodes={nodes} edges={graph.edges} nodeTypes={nodeTypes} fitView fitViewOptions={{padding:0.12}} minZoom={0.08} maxZoom={1.5} nodesDraggable={false} nodesConnectable={false} onPaneClick={()=>select("")} proOptions={{hideAttribution:true}}>
      <FitDeploymentGraph pane={pane} bounds={bounds} layout={graph.nodes.map(node=>`${node.id}:${node.position.x}:${node.position.y}`).join("|")} />
      <Background gap={24} size={1} color="var(--border)" /><ViewControls bounds={bounds} />
    </ReactFlow></div>
    {!graph.targets.length && <p className="absolute left-8 top-24 text-sm text-muted-foreground">No targets declared for this environment.</p>}
  </div>;
}


// Refit after pane resizing or model layout changes, not when selection changes.
function FitDeploymentGraph({layout,bounds,pane}: {layout:string;bounds:{x:number;y:number;width:number;height:number};pane:RefObject<HTMLDivElement|null>}) {
  const ready = useNodesInitialized();
  const {setViewport} = useReactFlow();
  useEffect(()=>{
    const element = pane.current;
    if (!element) return;
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(()=>{
        if (element.clientWidth && element.clientHeight) void setViewport(getViewportForBounds(bounds,element.clientWidth,element.clientHeight,0.08,1.5,0.12),{duration:0});
      });
    };
    const observer = new ResizeObserver(fit);
    observer.observe(element); fit();
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);};
  },[ready,layout,bounds.width,bounds.height,pane,setViewport]);
  return null;
}
