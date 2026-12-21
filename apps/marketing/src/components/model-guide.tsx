import { HeroTitle } from "./hero-title";
import { useSearchParams } from "react-router-dom";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import {
  Box,
  Boxes,
  Code2,
  Database,
  FileText,
  GitBranch,
  Layers,
  ShieldCheck,
  TestTube2,
  ArrowRight,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ModelDiagram } from "./model-diagram";
import { ModelReference } from "./model-reference";
import { visibleSection } from "@/lib/visible-section";

type Node = { name: string; kind: string; text: string; icon: typeof Box };
const topics = [
  {
    id: "architecture",
    label: "Architecture",
    title: "C4-based architecture",
    sentence:
      "Each level belongs inside the one above it. Select a level to look closer.",
    edge: "contains",
    nodes: [
      {
        name: "Forge Workspace",
        kind: "System",
        text: "The example system boundary, members and external identity provider.",
        icon: Boxes,
      },
      {
        name: "Forge workspace helpers",
        kind: "Container",
        text: "The API handles document requests and checks access.",
        icon: Box,
      },
      {
        name: "Knowledge repository",
        kind: "Component",
        text: "The repository reads and stores knowledge documents.",
        icon: Layers,
      },
      {
        name: "read_document",
        kind: "Code",
        text: "Reads a document by ID within the caller’s project.",
        icon: Code2,
      },
    ],
  },
  {
    id: "data",
    label: "Data",
    title: "A business-focused data model",
    sentence:
      "Connect business meaning to the shape of the data and where it persists.",
    edge: "represented by",
    nodes: [
      {
        name: "Document",
        kind: "Entity",
        text: "A document’s lifecycle: draft, published, archived.",
        icon: FileText,
      },
      {
        name: "Knowledge record",
        kind: "Data Structure",
        text: "The fields and types that represent a stored document.",
        icon: Code2,
      },
      {
        name: "knowledge JSON files",
        kind: "Storage",
        text: "The knowledge JSON files is owned by the knowledge repository.",
        icon: Database,
      },
    ],
  },
  {
    id: "flows",
    label: "Flows",
    title: "Model activity throughout the system",
    sentence:
      "Move across services, then open a service to see the components involved.",
    edge: "request",
    nodes: [
      {
        name: "Web app",
        kind: "Container",
        text: "The web app sends the member’s document request to the API.",
        icon: Box,
      },
      {
        name: "Forge workspace helpers",
        kind: "Container",
        text: "The API checks project access before loading a document.",
        icon: GitBranch,
      },
      {
        name: "JSON metadata store",
        kind: "Container",
        text: "The JSON store returns knowledge documents within the caller’s project.",
        icon: Database,
      },
    ],
  },
  {
    id: "requirements",
    label: "Requirements & Tests",
    title: "Requirements mapped to tests",
    sentence:
      "Follow an obligation through its acceptance criterion to the actual test.",
    edge: "defines",
    nodes: [
      {
        name: "Knowledge access",
        kind: "Specification",
        text: "Groups the requirements for accessing knowledge documents.",
        icon: FileText,
      },
      {
        name: "Project isolation",
        kind: "Requirement",
        text: "Members can only read their own project’s knowledge documents.",
        icon: ShieldCheck,
      },
      {
        name: "Deny an outside read",
        kind: "Criterion",
        text: "Outside reads return access denied without document content.",
        icon: GitBranch,
      },
      {
        name: "Cross-project test",
        kind: "Test case",
        text: "Tests cross-project access; results are recorded separately.",
        icon: TestTube2,
      },
    ],
  },
  {
    id: "decisions",
    label: "Decisions",
    title: "Track agentic decision-making",
    sentence: "A decision explains why one model item affects another.",
    edge: "explains",
    nodes: [
      {
        name: "Project isolation",
        kind: "Requirement",
        text: "Project isolation is the reason for this decision.",
        icon: ShieldCheck,
      },
      {
        name: "Scope every read",
        kind: "Decision",
        text: "Require project on every JSON store read.",
        icon: GitBranch,
      },
      {
        name: "read_document",
        kind: "Code",
        text: "read_document must filter reads by project.",
        icon: Code2,
      },
    ],
  },
  {
    id: "files",
    label: "Files",
    title: "Code and domain knowledge, connected",
    sentence:
      "Tracked records and source annotations combine into a generated model.",
    edge: "merges into",
    nodes: [
      {
        name: ".forge/",
        kind: "Central records",
        text: "Individual model files and knowledge documents live in .forge/.",
        icon: FileText,
      },
      {
        name: "Source & tests",
        kind: "Annotations",
        text: "Implementation records stay beside source code and tests.",
        icon: Code2,
      },
      {
        name: "Connected model",
        kind: "Generated view",
        text: "Combines central records and source annotations.",
        icon: Boxes,
      },
      {
        name: "Domain guidance",
        kind: "Knowledge",
        text: "Domain guidance lives in .forge/knowledge/.",
        icon: FileText,
      },
    ],
  },
  {
    id: "integrity",
    label: "Review",
    title: "Know what needs reviewing",
    sentence: "Keep the reviewed commit and make later changes visible.",
    edge: "then",
    nodes: [
      {
        name: "Commit A",
        kind: "Reviewed",
        text: "Code and documentation were checked at commit A.",
        icon: ShieldCheck,
      },
      {
        name: "Commit B",
        kind: "Code changed",
        text: "The code changed at B; the review still covers A.",
        icon: Code2,
      },
      {
        name: "Review the change",
        kind: "Next action",
        text: "Check the changed code and record a new review.",
        icon: GitBranch,
      },
    ],
  },
] satisfies {
  id: string;
  label: string;
  title: string;
  sentence: string;
  edge: string;
  nodes: Node[];
}[];

function jump(event: MouseEvent<HTMLAnchorElement>, id: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const target = document.getElementById(id);
  if (!target) return;
  window.history.replaceState(window.history.state, "", `#${id}`);
  target.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
    block: "start",
  });
}
const definitions: Record<string, string[]> = {
  architecture: [
    "A system defines its boundary, users and dependencies.",
    "A container is an application, service, worker or data store.",
    "A component owns a responsibility within one container.",
    "Code records link functions, classes and modules to components.",
  ],
  data: [
    "An entity defines business meaning and lifecycle.",
    "A structure defines the fields and types of a data record.",
    "Storage records the location and owning component or container.",
  ],
  flows: [
    "A trigger starts a flow across the system’s containers.",
    "Component flows describe the steps inside one container.",
    "Next links define progression, alternatives and termination.",
  ],
  requirements: [
    "A specification groups requirements and acceptance criteria.",
    "A requirement states what must be true.",
    "A criterion describes an observable condition.",
    "Tests verify criteria; results are recorded separately.",
  ],
  decisions: [
    "From links the requirement or constraint behind a decision.",
    "Record the choice and the person’s or agent’s rationale.",
    "To links the model element affected by the decision.",
  ],
  files: [
    "Individual model files and knowledge documents live in .forge/.",
    "Source annotations describe implementation and test mappings.",
    "Generated views combine records and their links.",
    "Forge knowledge stores domain guidance in the central records.",
  ],
  integrity: [
    "A review records which version of the code was checked.",
    "Code changes need a new review.",
    "Check the description against the code and record the review.",
  ],
};
function Explorer({
  topic,
  example,
  onDetails,
}: {
  topic: (typeof topics)[number];
  example: boolean;
  onDetails: () => void;
}) {
  const [active, setActive] = useState(0);
  const [inspection, setInspection] = useState<string | null>(null);
  useEffect(() => {
    setActive(0);
    setInspection(null);
  }, [example]);
  return (
    <section className="wrap section mv-section" id={topic.id}>
      <h2>{topic.title}</h2>
      <div className={`mv-canvas mv-${topic.id}`}>
        <div className="mv-selection" aria-live="polite">
          <div className="mv-selection-copy">
            {[
              ...definitions[topic.id],
              ...topic.nodes.map((node) => node.text),
            ].map((text, index) => {
              const visible =
                !inspection &&
                index === active + (example ? definitions[topic.id].length : 0);
              return (
                <p
                  key={index}
                  title={text}
                  aria-hidden={!visible}
                  style={{ visibility: visible ? "visible" : "hidden" }}
                >
                  {text}
                </p>
              );
            })}
            {inspection && <p title={inspection}>{inspection}</p>}
          </div>
          <button type="button" onClick={onDetails}>
            Details <ArrowRight size={16} />
            <span className="sr-only"> about {topic.label.toLowerCase()}</span>
          </button>
        </div>
        <p className="mv-diagram-hint">
          Scroll horizontally to explore the diagram.
        </p>
        <div
          className="mv-diagram-scroll"
          tabIndex={0}
          role="group"
          aria-label={`${topic.label} diagram`}
        >
          <ModelDiagram
            topic={topic.id}
            example={example}
            selected={active}
            onSelect={setActive}
            onInspect={setInspection}
          />
        </div>
      </div>
    </section>
  );
}
export function ModelGuide() {
  const [detail, setDetail] = useState<string | null>(null);
  const [lastDetail, setLastDetail] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const [example, setExample] = useState(
    () => searchParams.get("view") === "example",
  );
  const [current, setCurrent] = useState("architecture");
  const navRef = useRef<HTMLElement>(null);
  const detailTrigger = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const active = nav.querySelector<HTMLElement>(
        '[aria-current="location"]',
      );
      if (!active) return;
      nav.style.setProperty("--index-x", `${active.offsetLeft}px`);
      nav.style.setProperty("--index-width", `${active.offsetWidth}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [current]);
  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    const bar = document.querySelector<HTMLElement>(".mv-section-bar");
    const update = () => {
      const height = header?.getBoundingClientRect().height || 88;
      const barHeight = bar?.getBoundingClientRect().height || 72;
      document.documentElement.style.setProperty(
        "--model-header-height",
        `${height}px`,
      );
      document.documentElement.style.setProperty(
        "--model-nav-height",
        `${barHeight}px`,
      );
      const bounds = topics.flatMap((topic) => {
        const section = document.getElementById(topic.id);
        const heading = section?.querySelector("h2");
        const canvas = section?.querySelector(".mv-canvas");
        return heading && canvas
          ? [
              {
                id: topic.id,
                top: heading.getBoundingClientRect().top,
                bottom: canvas.getBoundingClientRect().bottom,
              },
            ]
          : [];
      });
      setCurrent((previous) =>
        visibleSection(
          bounds,
          height + barHeight,
          window.innerHeight,
          previous,
        ),
      );
    };
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    update();
    const resize = new ResizeObserver(schedule);
    if (header) resize.observe(header);
    if (bar) resize.observe(bar);
    document
      .querySelectorAll(".mv-section")
      .forEach((section) => resize.observe(section));
    const visibility = new IntersectionObserver(schedule, {
      threshold: [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1],
    });
    document
      .querySelectorAll(".mv-section h2, .mv-section .mv-canvas")
      .forEach((element) => visibility.observe(element));
    document.addEventListener("scroll", schedule, {
      passive: true,
      capture: true,
    });
    document.addEventListener("scrollend", update);
    window.visualViewport?.addEventListener("resize", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      visibility.disconnect();
      document.removeEventListener("scroll", schedule, true);
      document.removeEventListener("scrollend", update);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.removeEventListener("resize", schedule);
      document.documentElement.style.removeProperty("--model-header-height");
      document.documentElement.style.removeProperty("--model-nav-height");
    };
  }, []);
  return (
    <div className="model-guide visual-model">
      <section className="page-hero wrap">
        <HeroTitle
          first="A model of your software,"
          second="connected to the code."
        />
      </section>
      <div className="mv-section-bar">
        <div className="wrap mv-bar-inner">
          <nav
            ref={navRef}
            className="mg-index"
            aria-label="Model guide sections"
          >
            {topics.map((topic) => (
              <a
                key={topic.id}
                aria-current={current === topic.id ? "location" : undefined}
                href={`#${topic.id}`}
                onClick={(event) => jump(event, topic.id)}
              >
                {topic.label}
              </a>
            ))}
            <span className="mv-index-indicator" aria-hidden="true" />
          </nav>
          <Tabs
            value={example ? "example" : "model"}
            onValueChange={(value) => setExample(value === "example")}
          >
            <TabsList aria-label="Diagram content">
              <TabsTrigger value="model">Vocabulary</TabsTrigger>
              <TabsTrigger value="example">Example</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>
      {topics.map((topic) => (
        <Explorer
          key={topic.id}
          topic={topic}
          example={example}
          onDetails={() => {
            detailTrigger.current = document.activeElement as HTMLElement;
            setLastDetail(topic.id);
            setDetail(topic.id);
          }}
        />
      ))}
      <Dialog
        open={detail !== null}
        onOpenChange={(open) => {
          if (!open) setDetail(null);
        }}
      >
        <DialogContent
          className="mv-dialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            detailTrigger.current?.focus({ preventScroll: true });
          }}
        >
          <DialogTitle>
            {topics.find((topic) => topic.id === lastDetail)?.label}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Definitions and rules, followed by a labeled knowledge documents
            application example.
          </DialogDescription>
          {lastDetail && <ModelReference topic={lastDetail} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
// @forge:component
// id: commercial_model_guide
// name: Commercial Model Guide
// description: Explain the model using interactive fictional examples; these are not live customer
//   snapshots.
// container: container:commercial_browser
// responsibilities:
// - Explain the model using interactive fictional examples; these are not live customer snapshots.
// verification:
//   required: []
// @forge:end
// @forge:code
// id: render_model_guide
// name: Render Model Guide
// description: Explain model layers with selectable examples and section navigation.
// component: component:commercial_model_guide
// verification:
//   required: []
//   exceptions:
//   - type: unit.negative
//     reason: This record renders fixed or caller-supplied presentation without a validation or
//       rejection contract. Content/semantics are tested; access decisions and invalid-domain input
//       belong to callers.
//     owner: Forge maintainers
//     review_condition: The record gains input validation, permission logic, external I/O or a failure
//       branch.
// @forge:end
