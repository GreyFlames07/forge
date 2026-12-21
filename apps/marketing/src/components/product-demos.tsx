import { useEffect, useRef, useState } from "react";
import { createModelGraph } from "./model-diagram";
import { Link } from "./navigation";
import { Button } from "./ui/button";
import {
  Box,
  Terminal,
  BookOpen,
  Layers,
  Database,
  GitBranch,
  FlaskConical,
  LayoutDashboard,
  PanelLeft,
  ChevronRight,
  ChevronLeft,
  Code2,
} from "lucide-react";

import {
  ReactFlow,
  Handle,
  Position,
  MarkerType,
  type NodeProps,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

// Presentation fixtures are independent of customer projects and runtime data.
const commands = [
  {
    command: "forge init",
    output: "Create .forge/ project files\nSet up agent integration",
    title: "Set Up a Project",
    benefit: "Get your project ready for Forge.",
    why: "Create the project files and agent instructions in one command. You can start working without setting each one up by hand.",
  },
  {
    command: "forge doctor",
    output: "Check project configuration\nCheck required tools and model",
    title: "Find Setup Problems",
    benefit: "Find out what needs fixing.",
    why: "Check for missing tools, configuration errors and broken model references before you start a task.",
  },
  {
    command: "forge status",
    output: "Read model source\nShow freshness and findings",
    title: "Inspect Model Freshness",
    benefit: "Pick up where you left off.",
    why: "Inspect source identity, stale design records and model findings before planning your next change.",
  },
  {
    command: 'forge context --task "Review document access"',
    output:
      "Index relevant files, requirements and decisions\nInclude script commands, source pointers and coverage limits",
    title: "Give an Agent Context",
    benefit: "Spend less time explaining your project.",
    why: "Get a bounded reading index with summaries and relevance reasons. Follow file pointers and expand individual records instead of loading the entire model.",
  },
  {
    command: "forge test --list",
    output:
      "List .forge/scripts/test/<target>.sh files\nInspect a target before running forge test TARGET -- ARGS",
    title: "Find Test Targets",
    benefit: "Use the same entry point from your agent or terminal.",
    why: "Forge invokes the chosen canonical test script directly. The script owns prerequisites and reports; its output and exit status pass through unchanged.",
  },
  {
    command: "forge deploy --list",
    output:
      "List .forge/scripts/deploy/<target>.sh files\nDeploy only an explicit target with forge deploy TARGET -- ARGS",
    title: "Find Deployment Targets",
    benefit: "Keep your existing release tools and controls.",
    why: "Choose an existing project script after checking its effects and arguments. Forge forwards the command; your release tooling owns approvals and deployment verification.",
  },
  {
    command: "forge check",
    output: "Validate model records\nReport unresolved design references",
    title: "Validate the Model",
    benefit: "Find broken design references.",
    why: "Validate schemas and relationships without executing customer source code.",
  },
  {
    command: "forge update skills --dry-run",
    output: "Compare installed skills\nReport proposed updates and conflicts",
    title: "Review Skill Updates",
    benefit: "Check for conflicts before you update.",
    why: "Compare the latest skills with your installed files. Review proposed changes and conflicts before anything is overwritten.",
  },
  {
    command: "forge launch",
    output: "Start local dashboard\nOpen project in your browser",
    title: "Open the Dashboard",
    benefit: "Understand the code without opening every file.",
    why: "Open the architecture in your browser, select a component and follow it to the source. Keep its purpose, requirements and code in view while you review a change.",
  },
];
const skills = [
  [
    "forge",
    "Use the model while you work.",
    "Give your coding agent scoped design context, then keep source annotations and architecture aligned as it implements changes with your existing tools.",
  ],
  [
    "forge-setup",
    "Connect your project to its model.",
    "Initialize architecture records and install model guidance without overwriting customer-owned files.",
  ],
  [
    "forge-architect",
    "Turn product goals into a clear design.",
    "Clarify who has the problem and what needs to improve. Design the affected components, security boundaries and acceptance criteria, including how the result should be verified.",
  ],
  [
    "forge-hydrate",
    "Get to know an existing codebase.",
    "Have your agent read the code, tests and deployment files, then map the components and their connections. You get a starting point for understanding the system, with gaps called out for review.",
  ],
  [
    "forge-model-maintain",
    "Keep architecture aligned with source.",
    "Reconcile source-owned annotations and design records, or migrate supported model formats, while preserving stable identities and explicit review history.",
  ],
  [
    "forge-review",
    "Check that the model still matches the code.",
    "Ask your agent to compare requirements, security boundaries and verification design with source. Find stale descriptions, broken links and unsupported claims before someone relies on them.",
  ],
];
function usePlayback() {
  const ref = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media?.matches ?? false);
    update();
    media?.addEventListener("change", update);
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.2 },
    );
    if (ref.current) observer.observe(ref.current);
    return () => {
      observer.disconnect();
      media?.removeEventListener("change", update);
    };
  }, []);
  return {
    ref,
    running: visible && !reduced && !hovered && !focused,
    interaction: {
      onMouseEnter: () => setHovered(true),
      onMouseLeave: () => setHovered(false),
      onFocusCapture: () => setFocused(true),
      onBlurCapture: (event: React.FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      },
    },
    reduced,
  };
}
function DemoNavigation({
  kind,
  selected,
  count,
  onSelect,
}: {
  kind: "Command" | "Skill";
  selected: number;
  count: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div
      className="demo-navigation"
      role="group"
      aria-label={`${kind} Navigation`}
    >
      <span>
        {selected + 1} / {count}
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Previous ${kind}`}
        onClick={() => onSelect((selected + count - 1) % count)}
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Next ${kind}`}
        onClick={() => onSelect((selected + 1) % count)}
      >
        <ChevronRight size={18} aria-hidden="true" />
      </Button>
    </div>
  );
}
export function CliDemo() {
  const playback = usePlayback();
  const [step, setStep] = useState(0);
  const [characters, setCharacters] = useState(0);
  const item = commands[step];
  const commandList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = commandList.current;
    const selected = list?.children[step] as HTMLElement | undefined;
    if (!list || !selected) return;
    const start = list.scrollLeft;
    const end = Math.max(
      0,
      Math.min(
        list.scrollWidth - list.clientWidth,
        selected.offsetLeft - (list.clientWidth - selected.clientWidth) / 2,
      ),
    );
    if (step === 0 || playback.reduced) {
      list.scrollLeft = step === 0 ? 0 : end;
      return;
    }
    let frame = 0;
    const started = performance.now();
    const animate = (now: number) => {
      const progress = Math.min(1, (now - started) / 850);
      // Quintic ease-in-out starts and lands without a sudden change in speed.
      const eased =
        progress < 0.5 ? 16 * progress ** 5 : 1 - (-2 * progress + 2) ** 5 / 2;
      list.scrollLeft = start + (end - start) * eased;
      if (progress < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [step, playback.reduced]);
  useEffect(() => {
    if (!playback.running) return;
    const timer = setTimeout(
      () => {
        if (characters < item.command.length)
          setCharacters((value) => value + 1);
        else {
          setStep((value) => (value + 1) % commands.length);
          setCharacters(0);
        }
      },
      characters < item.command.length ? 65 : 4000,
    );
    return () => clearTimeout(timer);
  }, [playback.running, characters, item.command]);
  const complete = playback.reduced || characters === item.command.length;
  return (
    <div
      className="toolkit-canvas product-demo"
      ref={playback.ref}
      {...playback.interaction}
    >
      <div
        className="cli-command-strip"
        ref={commandList}
        aria-label="CLI commands"
      >
        {commands.map((command, index) => (
          <button
            key={command.command}
            aria-label={command.title}
            aria-pressed={step === index}
            onClick={() => {
              setStep(index);
              setCharacters(command.command.length);
            }}
          >
            <Terminal size={18} />
            <span>
              {command.title}
              <code>{command.command.split(" --")[0]}</code>
            </span>
          </button>
        ))}
      </div>
      <DemoNavigation
        kind="Command"
        selected={step}
        count={commands.length}
        onSelect={(index) => {
          setStep(index);
          setCharacters(commands[index].command.length);
        }}
      />
      <div className="terminal-demo-grid">
        <div>
          <div className="demo-terminal" aria-label="CLI command preview">
            <div className="terminal-command">
              <span aria-hidden="true">$ </span>
              {playback.reduced
                ? item.command
                : item.command.slice(0, characters)}
              <span className="terminal-cursor" aria-hidden="true">
                ▍
              </span>
            </div>
            <pre style={{ opacity: complete ? 1 : 0 }}>{item.output}</pre>
          </div>
        </div>
        <aside className="demo-explanation">
          <h3>{item.benefit}</h3>
          <p>{item.why}</p>
        </aside>
      </div>
    </div>
  );
}
export function SkillsDemo() {
  const playback = usePlayback();
  const [selected, setSelected] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!playback.running) return;
    const timer = setInterval(
      () => setSelected((value) => (value + 1) % skills.length),
      6500,
    );
    return () => clearInterval(timer);
  }, [playback.running, selected]);
  useEffect(() => {
    const container = list.current;
    const row = container?.children[selected] as HTMLElement | undefined;
    if (container && row)
      container.scrollTo({
        top: Math.floor(selected / 4) * row.clientHeight * 4,
        behavior: selected === 0 || playback.reduced ? "instant" : "smooth",
      });
  }, [selected, playback.reduced]);
  return (
    <div
      className="toolkit-canvas product-demo"
      ref={playback.ref}
      {...playback.interaction}
    >
      <DemoNavigation
        kind="Skill"
        selected={selected}
        count={skills.length}
        onSelect={setSelected}
      />
      <div className="skills-demo-grid">
        <div className="skill-catalogue" ref={list}>
          {skills.map(([name], index) => (
            <button
              key={name}
              aria-pressed={index === selected}
              onClick={() => {
                setSelected(index);
              }}
            >
              <BookOpen size={18} />
              <span>
                <strong>{name}</strong>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
        <aside className="demo-explanation">
          <h3>{skills[selected][1]}</h3>
          <p>{skills[selected][2]}</p>
        </aside>
      </div>
    </div>
  );
}
// Share the model page's architecture records rather than maintaining another example.
const architecture = createModelGraph("architecture", true);
const containers = createModelGraph("flows", true).nodes;
const components = architecture.nodes
  .filter((node) => node.data.kind === "Component")
  .map((node) => ({
    id: node.id,
    name: node.data.label,
    container: architecture.nodes.find((parent) => parent.id === node.parentId)!
      .data.label,
    description: node.data.description!,
    symbol: architecture.nodes.find((child) => child.parentId === node.id)!.data
      .label,
  }));
type PreviewNode = Node<
  {
    label: string;
    active?: boolean;

    onSelect?: () => void;
  },
  "record"
>;
function DashboardRecord({ data }: NodeProps<PreviewNode>) {
  const Tag = data.onSelect ? "button" : "div";
  return (
    <>
      <Handle type="target" position={Position.Top} />
      <Tag
        className="dashboard-graph-record nodrag nopan"
        aria-pressed={data.onSelect ? data.active : undefined}
        onClick={data.onSelect}
      >
        <Box size={18} />
        {data.label}
      </Tag>
      <Handle type="source" position={Position.Bottom} />
    </>
  );
}
const previewNodeTypes = {
  record: DashboardRecord,
  boundary: ({ data }: NodeProps) => (
    <span className="dashboard-boundary-label">{String(data.label)}</span>
  ),
};
function DashboardGraph({
  level,
  selected,
  onSelect,
  onOpen,
}: {
  level: "containers" | "components";
  selected: number;
  onSelect: (index: number) => void;
  onOpen: () => void;
}) {
  const record = (
    id: string,
    label: string,
    x: number,
    y: number,
    onClick: (() => void) | undefined,
    active = false,
  ): PreviewNode => ({
    id,
    type: "record",
    position: { x, y },
    data: {
      label,
      active,
      onSelect: onClick,
    },
    style: { width: 240, height: 80 },
  });
  const nodes: Node[] =
    level === "containers"
      ? containers.map((node, index) =>
          record(
            node.id,
            node.data.label,
            60,
            index * 150,
            node.id === "api" ? onOpen : undefined,
            node.id === "api",
          ),
        )
      : [
          ...["Web app", "Forge workspace helpers"].map((label, index) => ({
            id: `boundary-${index}`,
            type: "boundary",
            position: { x: 20, y: index * 310 },
            data: { label },
            style: { width: 320, height: 270 },
            className: "dashboard-graph-boundary",
          })),
          ...["screen", "client", "access", "component"].map((id, index) => {
            const componentIndex = components.findIndex(
              (item) => item.id === id,
            );
            return record(
              id,
              components[componentIndex].name,
              80,
              50 + Math.floor(index / 2) * 310 + (index % 2) * 115,
              () => onSelect(componentIndex),
              selected === componentIndex,
            );
          }),
        ];
  const pairs =
    level === "containers"
      ? [
          ["web", "api", "request"],
          ["api", "db", "read"],
        ]
      : [
          ["screen", "client", "request"],
          ["client", "access", "check access"],
          ["access", "component", "allowed"],
        ];
  const edges: Edge[] = pairs.map(([source, target, label]) => ({
    id: `${source}-${target}`,
    source,
    target,
    label,
    type: "smoothstep",
    style: { stroke: "var(--muted-foreground)", strokeDasharray: "5 5" },
    labelStyle: { fill: "var(--muted-foreground)", fontSize: 11 },
    labelBgStyle: { fill: "var(--background)" },
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: "var(--muted-foreground)",
    },
  }));
  return (
    <div
      className="dashboard-react-flow"
      aria-label="Forge Workspace document access graph"
    >
      <ReactFlow
        key={level}
        nodes={nodes}
        edges={edges}
        nodeTypes={previewNodeTypes}
        fitView
        fitViewOptions={{ padding: 0.1 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        panOnDrag={false}
        panOnScroll={false}
        zoomOnScroll={false}
        zoomOnPinch={false}
        zoomOnDoubleClick={false}
        preventScrolling={false}
        deleteKeyCode={null}
        proOptions={{ hideAttribution: true }}
      />
    </div>
  );
}
export function DashboardDemo() {
  const [selected, setSelected] = useState(0);
  const [level, setLevel] = useState<"containers" | "components">("containers");
  const item = components[selected];
  const componentButton = useRef<HTMLButtonElement>(null);
  return (
    <div className="toolkit-canvas dashboard-preview-canvas">
      <div
        className="workbench-preview"
        role="group"
        aria-label="Interactive dashboard preview of the Forge Workspace example"
      >
        <aside className="workbench-sidebar">
          <div className="workbench-brand">
            <span>
              <svg
                viewBox="-12 -8 152 196"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                strokeLinejoin="round"
              >
                <path d="M4 11.5 64 51.5 4 91.5ZM124 11.5 64 51.5 124 91.5Z" />
                <path d="M54 86.5h20v55H54z" fill="#ff8054" />
                <circle cx="64" cy="156.5" r="15" fill="#ff8054" />
                <circle cx="64" cy="51.5" r="42.5" fill="#ff8054" />
              </svg>
            </span>
            Forge
          </div>
          <div className="workbench-nav-label">
            <LayoutDashboard />
            Overview
          </div>
          <button
            className="workbench-nav-active"
            onClick={() => setLevel("containers")}
            aria-pressed={level === "containers"}
          >
            <Layers />
            Architecture
            <ChevronRight />
          </button>
          <button
            className="workbench-nav-child"
            onClick={() => setLevel("containers")}
            aria-pressed={level === "containers"}
          >
            Containers
          </button>
          <button
            ref={componentButton}
            className="workbench-nav-child"
            onClick={() => setLevel("components")}
            aria-pressed={level === "components"}
          >
            Components
          </button>
          <div className="workbench-nav-label">
            <Database />
            Data
          </div>
          <div className="workbench-nav-label">
            <GitBranch />
            Decisions
          </div>
          <div className="workbench-nav-label">
            <BookOpen />
            Supporting documents
          </div>
          <div className="workbench-nav-label">
            <FlaskConical />
            Requirements
          </div>
        </aside>
        <div className="workbench-preview-content">
          <div className="workbench-header">
            <PanelLeft size={15} />
            <span>
              Architecture /{" "}
              {level === "containers" ? "Containers" : "Components"}
            </span>
            <small>Illustrative Project</small>
          </div>
          <div className="workbench-split">
            <div className="workbench-diagram">
              <DashboardGraph
                level={level}
                selected={selected}
                onSelect={setSelected}
                onOpen={() => {
                  setLevel("components");
                  componentButton.current?.focus();
                }}
              />
            </div>
            <aside className="workbench-inspector">
              <h3>{level === "containers" ? "Forge Workspace" : item.name}</h3>
              <h4>Purpose</h4>
              <p>
                {level === "containers"
                  ? "Let members read knowledge documents within their own project."
                  : item.description}
              </p>
              {level === "containers" ? (
                <>
                  <h4>Boundary</h4>
                  <p>
                    The web app requests a document. Forge workspace helpers
                    check project access before reading the JSON metadata store.
                    Select Forge workspace helpers to inspect its components.
                  </p>
                </>
              ) : (
                <>
                  <h4>Container</h4>
                  <p>{item.container}</p>
                  {item.id === "component" && (
                    <>
                      <h4>Source</h4>
                      <code>examples/forge_workspace/src/knowledge.py</code>
                    </>
                  )}
                  <h4>Symbol</h4>
                  <code>{item.symbol}</code>
                  <h4>Requirement</h4>
                  <p>
                    Members can only read their own project’s knowledge
                    documents.
                  </p>
                  <h4>Review</h4>
                  <p>
                    Illustrative state: the access-check design needs review
                    against its source.
                  </p>
                </>
              )}
            </aside>
          </div>
          <Link
            className="workbench-model-link"
            to="/model?view=example#architecture"
          >
            Explore This Model <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
// @forge:code
// id: render_product_demos
// name: render product demos
// description: "Render browsable CLI and skill demonstrations and a dashboard graph sharing the\
//   \ model guide\u2019s Forge Workspace architecture, with project isolation and explicit design\
//   \ review status."
// component: component:commercial_site
// verification:
//   required: []
// @forge:end
