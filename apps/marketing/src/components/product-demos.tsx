import { useEffect, useRef, useState } from "react";
import {
  UserRound,
  Globe,
  Box,
  Terminal,
  BookOpen,
  Layers,
  Database,
  GitBranch,
  FlaskConical,
  Rocket,
  LayoutDashboard,
  PanelLeft,
  ChevronRight,
  Blocks,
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
    command: "forge init --local-only",
    output: "Create .forge/ project files\nSet up agent integration",
    title: "Set up a project",
    benefit: "Get your project ready for Forge.",
    why: "Create the project files and agent instructions in one command. You can start working without setting each one up by hand.",
  },
  {
    command: "forge doctor",
    output: "Check project configuration\nCheck required tools and model",
    title: "Find setup problems",
    benefit: "Find out what needs fixing.",
    why: "Check for missing tools, configuration errors and broken model references before you start a task.",
  },
  {
    command: "forge status",
    output: "Read project state\nShow recorded runs",
    title: "See where work stands",
    benefit: "Pick up where you left off.",
    why: "See the project’s current state and recorded runs when you return to work. You don’t need to reconstruct the last session from terminal history.",
  },
  {
    command: 'forge agent context --task "Add note search"',
    output: "Read architecture and documents\nAssemble task context",
    title: "Give an agent context",
    benefit: "Spend less time explaining your project.",
    why: "Gather the architecture and documents relevant to your task, so your agent has something concrete to work from before it edits code.",
  },
  {
    command: "forge runs list",
    output: "Read recorded operations\nShow recent runs and their states",
    title: "Inspect past runs",
    benefit: "See what happened last time.",
    why: "Look up previous runs and their recorded status. Find the operation you need to inspect without searching through terminal output.",
  },
  {
    command: "forge update skills --dry-run",
    output: "Compare installed skills\nReport proposed updates and conflicts",
    title: "Review skill updates",
    benefit: "Check for conflicts before you update.",
    why: "Compare the latest skills with your installed files. Review proposed changes and conflicts before anything is overwritten.",
  },
  {
    command: "forge launch --local",
    output: "Start local dashboard\nOpen project in your browser",
    title: "Open the dashboard",
    benefit: "Understand the code without opening every file.",
    why: "Open the architecture in your browser, select a component and follow it to the source. Keep its purpose, requirements and code in view while you review a change.",
  },
];
const skills = [
  [
    "forge-business",
    "Decide what is worth building.",
    "Your agent helps you identify who has the problem, how they handle it today and what needs to improve. Use those answers to choose a useful first version.",
  ],
  [
    "forge-hydrate",
    "Get to know an existing codebase.",
    "Have your agent read the code, tests and deployment files, then map the components and their connections. You get a starting point for understanding the system, with gaps called out for review.",
  ],
  [
    "forge-architect",
    "Work out what a change will touch.",
    "Before coding, have your agent trace the affected components, data and flows. Agree on the tasks and how you’ll check the result, so the scope is clear.",
  ],
  [
    "forge-build",
    "Make the change and update its documentation.",
    "Your agent implements the agreed tasks, adds tests and updates the model alongside the code. The next person can see what changed without piecing it together from a diff.",
  ],
  [
    "forge-test",
    "See which requirements hold up in testing.",
    "Have your agent test the acceptance criteria and attach the results. See what passed, what failed and what could not be checked before you decide the work is ready.",
  ],
  [
    "forge-security",
    "Check who can access your code and data.",
    "Have your agent check who can access each operation and where sensitive data goes. Turn gaps in authentication, permissions and data handling into specific fixes and tests.",
  ],
  [
    "forge-review",
    "Check that the model still matches the code.",
    "Ask your agent to compare the model with the implementation and test evidence. Find stale descriptions, broken links and unsupported claims before someone relies on them.",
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
const components = [
  {
    name: "Note screen",
    container: "Web app",
    description: "Displays a note and handles the reader’s actions.",
    file: "src/web/note_screen.tsx",
    symbol: "render_note",
  },
  {
    name: "Note repository",
    container: "Notes API",
    description: "Loads a note using its ID and the caller’s organization.",
    file: "src/storage/note_repository.py",
    symbol: "fetch_note",
  },
  {
    name: "Access check",
    container: "Notes API",
    description:
      "Checks whether the caller belongs to the note’s organization.",
    file: "src/api/access.py",
    symbol: "authorize_read",
  },
];
type PreviewNode = Node<
  {
    label: string;
    active?: boolean;
    horizontal?: boolean;
    kind?: string;
    onSelect?: () => void;
  },
  "record"
>;
function DashboardRecord({ data }: NodeProps<PreviewNode>) {
  const Tag = data.onSelect ? "button" : "div";
  return (
    <>
      <Handle
        type="target"
        position={data.horizontal ? Position.Left : Position.Top}
      />
      <Tag
        className="dashboard-graph-record nodrag nopan"
        aria-pressed={data.onSelect ? data.active : undefined}
        onClick={data.onSelect}
      >
        {data.kind === "person" ? (
          <UserRound size={18} />
        ) : data.kind === "external" ? (
          <Globe size={18} />
        ) : data.horizontal ? (
          <Box size={18} />
        ) : (
          <Blocks size={18} />
        )}
        {data.label}
      </Tag>
      <Handle
        type="source"
        position={data.horizontal ? Position.Right : Position.Bottom}
      />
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
  level: "system" | "components";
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
      horizontal: level === "system",
      kind: ["member", "admin", "guest"].includes(id)
        ? "person"
        : ["identity", "email"].includes(id)
          ? "external"
          : "system",
    },
    style: { width: 200, height: 68 },
  });
  const nodes: Node[] =
    level === "system"
      ? [
          record("member", "Member", 0, 0, undefined),
          record("admin", "Administrator", 0, 120, undefined),
          record("guest", "Guest reader", 0, 240, undefined),
          record("system", "Notes app", 280, 120, onOpen, true),
          record("identity", "Identity provider", 560, 60, undefined),
          record("email", "Email service", 560, 180, undefined),
        ]
      : [
          {
            id: "web",
            type: "boundary",
            position: { x: 20, y: 0 },
            data: { label: "Web app" },
            style: { width: 300, height: 130 },
            className: "dashboard-graph-boundary",
          },
          {
            id: "api",
            type: "boundary",
            position: { x: 20, y: 210 },
            data: { label: "Notes API" },
            style: { width: 300, height: 265 },
            className: "dashboard-graph-boundary",
          },
          record(
            "screen",
            "Note screen",
            70,
            40,
            () => onSelect(0),
            selected === 0,
          ),
          record(
            "access",
            "Access check",
            70,
            250,
            () => onSelect(2),
            selected === 2,
          ),
          record(
            "repository",
            "Note repository",
            70,
            385,
            () => onSelect(1),
            selected === 1,
          ),
        ];
  const pairs =
    level === "system"
      ? [
          ["member", "system", ""],
          ["admin", "system", ""],
          ["guest", "system", ""],
          ["system", "identity", ""],
          ["system", "email", ""],
        ]
      : [
          ["screen", "access", "request"],
          ["access", "repository", "authorized read"],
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
      aria-label="Fixed architecture diagram"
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
  const [selected, setSelected] = useState(1);
  const [level, setLevel] = useState<"system" | "components">("system");
  const item = components[selected];
  return (
    <div className="toolkit-canvas dashboard-preview-canvas">
      <div
        className="workbench-preview"
        role="group"
        aria-label="Interactive dashboard preview with sample project data"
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
            onClick={() => setLevel("system")}
            aria-pressed={level === "system"}
          >
            <Layers />
            Architecture
            <ChevronRight />
          </button>
          <div className="workbench-nav-child">Containers</div>
          <button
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
            Testing &amp; validation
          </div>
          <div className="workbench-nav-label">
            <Rocket />
            Deployments
          </div>
        </aside>
        <div className="workbench-preview-content">
          <div className="workbench-header">
            <PanelLeft size={15} />
            <span>Architecture</span>
          </div>
          <div className="workbench-split">
            <div className="workbench-diagram">
              <DashboardGraph
                level={level}
                selected={selected}
                onSelect={setSelected}
                onOpen={() => setLevel("components")}
              />
            </div>
            <aside className="workbench-inspector">
              <h3>{level === "system" ? "Notes app" : item.name}</h3>
              <h4>Purpose</h4>
              <p>
                {level === "system"
                  ? "Create and read notes within your organization."
                  : item.description}
              </p>
              {level === "system" ? (
                <>
                  <h4>Boundary</h4>
                  <p>
                    Web app, Notes API and note storage. Authentication and
                    email are external services. Select Notes app to inspect its
                    components.
                  </p>
                </>
              ) : (
                <>
                  <h4>Container</h4>
                  <p>{item.container}</p>
                  <h4>Source</h4>
                  <code>{item.file}</code>
                  <h4>Symbol</h4>
                  <code>{item.symbol}</code>
                  <h4>Requirement</h4>
                  <p>Members can read notes within their organization.</p>
                  <h4>Review</h4>
                  <p>Needs review after the latest code change.</p>
                </>
              )}
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}

// @forge:code
// id: render_product_demos
// name: render product demos
// description: Render illustrative product interactions for the public website.
// component: component:commercial_site
// @forge:end
