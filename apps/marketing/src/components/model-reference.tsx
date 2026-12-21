// Definitions follow docs/product-model-glossary.md; examples are local illustrations.
import { useState, type ReactNode } from "react";
import {
  Monitor,
  Box,
  Database,
  Layers,
  ArrowRight,
  Boxes,
  Code2,
  FileText,
  GitBranch,
  History,
  ShieldCheck,
  TestTube2,
} from "lucide-react";
import { Link } from "@/components/navigation";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";

const architecture = [
  {
    id: "system",
    label: "C1 · System",
    title: "What is a system?",
    text: "A system defines the software’s purpose, boundary, users and external dependencies.",
    example: "Forge Workspace",
    detail:
      "Agents read project knowledge and maintain architecture context. The identity provider is an illustrative dependency of this example application.",
    records: [
      ["Actor", "Project member"],
      ["External system", "Identity provider"],
      ["Boundary", "Forge Workspace and its owned services"],
    ],
    home: ".forge/system.yaml",
  },
  {
    id: "container",
    label: "C2 · Containers",
    title: "What is a container?",
    text: "A container is an application, service, worker or data store within a system. It records responsibilities, technology and source roots. It does not mean a Docker container.",
    example: "Forge workspace helpers",
    detail:
      "Reads project-scoped JSON knowledge and applies local review policies; transport adapters are illustrative.",
    records: [
      ["System", "Forge Workspace"],
      ["Technology", "Python local helpers"],
      ["Source root", "examples/forge_workspace/src/"],
    ],
    home: ".forge/containers/<id>.yaml",
  },
  {
    id: "component",
    label: "C3 · Components",
    title: "What is a component?",
    text: "A component is a responsibility within one container, such as a screen, access check or repository. Its description and interfaces live beside its implementation.",
    example: "Knowledge repository",
    detail: "Reads JSON knowledge indexes using the caller’s project ID.",
    records: [
      ["Container", "Forge workspace helpers"],
      ["Responsibility", "Project-scoped persistence"],
      ["Interface", "Read a document by ID and project"],
    ],
    home: "Implementation comments and annotations",
  },
  {
    id: "code",
    label: "C4 · Code",
    title: "What is a code record?",
    text: "A code record identifies a function, class or module and its owning component. Its description lives beside the code; its file and symbol locate the implementation.",
    example: "read_document",
    detail: "Reads a document only when its ID and project match the request.",
    records: [
      ["Component", "Knowledge repository"],
      ["File", "examples/forge_workspace/src/knowledge.py"],
      ["Symbol", "read_document"],
    ],
    home: "Source docstrings or annotations",
  },
];
const trace = [
  {
    id: "spec",
    label: "Specification",
    name: "Knowledge access",
    ref: "specification:knowledge_access",
    text: "A specification groups requirements and acceptance criteria and defines their scope. Knowledge access contains the rules for reading knowledge documents.",
    relation: "Applies to container:application",
  },
  {
    id: "requirement",
    label: "Requirement",
    name: "Keep projects isolated",
    ref: "requirement:project_isolation",
    text: "A requirement states what must be true. It belongs to one specification. Here, members must not read another project’s knowledge documents.",
    relation: "Belongs to specification:knowledge_access",
  },
  {
    id: "criterion",
    label: "Acceptance criterion",
    name: "Deny cross-project reads",
    ref: "criterion:prevent_cross_project_access",
    text: "An acceptance criterion is an observable condition for meeting a requirement. Here, a cross-project request must return access denied and no document content.",
    relation: "Belongs to requirement:project_isolation",
  },
  {
    id: "test",
    label: "Test case",
    name: "Reject another project’s document read",
    ref: "test_case:reject_cross_project_document_read",
    text: "A test case is a code record describing setup, action and assertions. Its verifies links identify the criteria it checks. Here, a member of project B requests a document owned by A.",
    relation: "verifies → criterion:prevent_cross_project_access",
  },
];
function Details({ rows }: { rows: string[][] }) {
  return (
    <dl className="mg-details">
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function More({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Accordion type="single" collapsible className="mg-more">
      <AccordionItem value="details">
        <AccordionTrigger>{title}</AccordionTrigger>
        <AccordionContent>{children}</AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
function StablePanels({
  active,
  children,
}: {
  active: number;
  children: ReactNode[];
}) {
  return (
    <div className="detail-panel-stack" aria-live="polite">
      {children.map((child, index) => (
        <div
          key={index}
          className="detail-panel"
          data-active={index === active}
          aria-hidden={index !== active}
          inert={index !== active}
        >
          {child}
        </div>
      ))}
    </div>
  );
}
export function ModelReference({ topic }: { topic: string }) {
  const [dataLevel, setDataLevel] = useState("entity");
  const [architectureLevel, setArchitectureLevel] = useState("system");
  const [selected, setSelected] = useState("spec");
  return (
    <div className="model-guide">
      {topic === "architecture" && (
        <section className="mg-reference-section architecture-reference">
          <Tabs
            value={architectureLevel}
            onValueChange={setArchitectureLevel}
            className="mg-explorer"
          >
            <TabsList aria-label="Architecture levels">
              {architecture.map((item, index) => {
                const Icon = [Boxes, Box, Layers, Code2][index];
                return (
                  <TabsTrigger value={item.id} key={item.id}>
                    <Icon size={18} strokeWidth={1.4} />
                    {item.label}
                  </TabsTrigger>
                );
              })}
            </TabsList>
            <div className="mg-panel-stack">
              {architecture.map((item) => (
                <TabsContent
                  forceMount
                  value={item.id}
                  key={item.id}
                  className="mg-split"
                  aria-hidden={architectureLevel !== item.id}
                  inert={architectureLevel !== item.id}
                >
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.text}</p>
                    <p className="mg-location">Stored in: {item.home}</p>
                  </div>
                  <article className="mg-example">
                    <p className="mg-example-label">Forge Workspace example</p>
                    <h3>{item.example}</h3>
                    <p>{item.detail}</p>
                    <Details
                      rows={[
                        ...item.records,
                        [
                          "Connects to",
                          item.id === "system"
                            ? "Contains the web app, Forge workspace helpers and JSON store."
                            : item.id === "container"
                              ? "Contains the request handler, access check and knowledge repository."
                              : item.id === "component"
                                ? "Owns read_document, the function that reads from storage."
                                : "Implements the repository’s read operation; tests can verify its behavior.",
                        ],
                      ]}
                    />
                  </article>
                </TabsContent>
              ))}
            </div>
          </Tabs>
          <div className="reference-extras">
            {" "}
            <div
              className="reference-extra"
              data-active={architectureLevel === "system"}
              aria-hidden={architectureLevel !== "system"}
              inert={architectureLevel !== "system"}
            >
              <More title="Actors and external systems">
                <p>
                  Actors interact with the system. External systems are
                  dependencies outside its ownership.
                </p>
              </More>
            </div>
            <div
              className="reference-extra"
              data-active={architectureLevel === "container"}
              aria-hidden={architectureLevel !== "container"}
              inert={architectureLevel !== "container"}
            >
              <More title="Container ownership">
                <p>
                  Each container belongs to one system. Source roots determine
                  component ownership; data stores may have none.
                </p>
              </More>
            </div>
            <div
              className="reference-extra"
              data-active={architectureLevel === "component"}
              aria-hidden={architectureLevel !== "component"}
              inert={architectureLevel !== "component"}
            >
              <More title="Component ownership">
                <p>
                  A component and its parent belong to the same container.
                  Parent relationships cannot cycle.
                </p>
              </More>
            </div>
            <div
              className="reference-extra"
              data-active={architectureLevel === "code"}
              aria-hidden={architectureLevel !== "code"}
              inert={architectureLevel !== "code"}
            >
              <More title="Test cases">
                <p>
                  A test case is a specialized code record. Tests spanning
                  components need no owning component. Each test has one
                  identity.
                </p>
              </More>
            </div>
          </div>
        </section>
      )}

      {topic === "data" && (
        <section className="mg-reference-section data-reference">
          <Tabs
            value={dataLevel}
            onValueChange={setDataLevel}
            className="mg-explorer"
          >
            <TabsList aria-label="Data model">
              <TabsTrigger value="entity">
                <FileText size={18} />
                Entity
              </TabsTrigger>
              <TabsTrigger value="structure">
                <Code2 size={18} />
                Data Structure
              </TabsTrigger>
              <TabsTrigger value="storage">
                <Database size={18} />
                Storage
              </TabsTrigger>
            </TabsList>
            <div className="mg-panel-stack">
              <TabsContent
                forceMount
                value="entity"
                className="mg-split"
                aria-hidden={dataLevel !== "entity"}
                inert={dataLevel !== "entity"}
              >
                <div>
                  <h3>What is an entity?</h3>
                  <p>
                    An entity is a business concept with meaning, ownership and
                    a lifecycle. Its owner is a container or component. It can
                    link to the structures that represent it.
                  </p>
                </div>
                <article className="mg-example">
                  <p className="mg-example-label">Forge Workspace example</p>
                  <h3>Document</h3>
                  <Details
                    rows={[
                      ["Owner", "Knowledge repository"],
                      ["States", "Active → Archived"],
                      ["Transition", "Owner archives a knowledge document"],
                      ["Linked flow", "Read knowledge document"],
                    ]}
                  />
                  <p>The entity owns the lifecycle; storage references it.</p>
                </article>
              </TabsContent>
              <TabsContent
                forceMount
                value="structure"
                className="mg-split"
                aria-hidden={dataLevel !== "structure"}
                inert={dataLevel !== "structure"}
              >
                <div>
                  <h3>What is a data structure?</h3>
                  <p>
                    A data structure defines a representation of information: a
                    request, response, event, state or stored record. It belongs
                    to a component and may represent an entity. Use one
                    definition: a source type, a contract document or modeled
                    fields.
                  </p>
                </div>
                <article className="mg-example">
                  <p className="mg-example-label">Forge Workspace example</p>
                  <h3>Knowledge response</h3>
                  <Details
                    rows={[
                      ["Kind", "Response"],
                      ["Entity", "Document"],
                      ["Component", "Document API handler"],
                      ["Definition", "Existing response type in source code"],
                    ]}
                  />
                  <p>Fields: document ID, title and body.</p>
                </article>
              </TabsContent>
              <TabsContent
                forceMount
                value="storage"
                className="mg-split"
                aria-hidden={dataLevel !== "storage"}
                inert={dataLevel !== "storage"}
              >
                <div>
                  <h3>What is a storage mapping?</h3>
                  <p>
                    A storage mapping records where data persists. It links an
                    entity and data structure to a store, location and owning
                    component or container.
                  </p>
                </div>
                <article className="mg-example">
                  <p className="mg-example-label">Forge Workspace example</p>
                  <h3>Knowledge JSON files</h3>
                  <Details
                    rows={[
                      ["Entity / owner", "Document / Knowledge repository"],
                      ["Store", "JSON metadata store"],
                      ["Location", "knowledge JSON files"],
                      ["Access", "Read by project and document_id"],
                    ]}
                  />
                  <p>
                    Retention and security obligations are linked requirements.
                  </p>
                </article>
              </TabsContent>
            </div>
          </Tabs>
          <div
            className="reference-extra"
            data-active={dataLevel === "structure"}
            aria-hidden={dataLevel !== "structure"}
            inert={dataLevel !== "structure"}
          >
            <More title="Fields and nested types">
              <p>
                Fields have a name, type and required flag. Types include
                primitives, references, arrays, maps, objects and enums.
              </p>
              <p>
                Required means present, not non-null. Field names must be
                unique. Constraints describe rules; they do not execute them.
              </p>
            </More>
          </div>
        </section>
      )}

      {topic === "flows" && <FlowReference />}

      {topic === "requirements" && (
        <section className="mg-reference-section">
          <Tabs
            value={selected}
            onValueChange={setSelected}
            className="mg-explorer"
          >
            <TabsList aria-label="Requirement trace">
              {trace.map((item, index) => {
                const Icon = [FileText, ShieldCheck, GitBranch, TestTube2][
                  index
                ];
                return (
                  <TabsTrigger key={item.id} value={item.id}>
                    <Icon size={16} />
                    {item.label}
                  </TabsTrigger>
                );
              })}
            </TabsList>
            <div className="detail-panel-stack">
              {trace.map((current) => (
                <TabsContent
                  forceMount
                  key={current.id}
                  value={current.id}
                  className="detail-panel"
                  data-active={selected === current.id}
                  aria-hidden={selected !== current.id}
                  inert={selected !== current.id}
                >
                  <article className="mg-example">
                    <h3>{current.name}</h3>
                    <p>{current.text}</p>
                    <Details rows={[["Connection", current.relation]]} />
                    <More title="Reference and test evidence">
                      <code>{current.ref}</code>
                      <p>Test results stay in the testing system.</p>
                    </More>
                  </article>
                </TabsContent>
              ))}
            </div>
          </Tabs>
          <More title="Scope, coverage and refinement">
            <p>
              A specification names its scope. Requirements inherit it unless
              they declare their own targets. Targets outside the parent scope
              need review.
            </p>
            <p>
              Each requirement belongs to one specification; each criterion
              belongs to one requirement. Requirements can refine broader
              requirements.
            </p>
            <p>
              Tests own the verifies links; criterion test lists are generated.
              Each link describes coverage. A link does not mean a test passed.
              Missing mappings remain visible.
            </p>
          </More>
        </section>
      )}

      {topic === "decisions" && (
        <section className="mg-reference-section">
          <ReferenceExplorer items={decisionDetails} />
          <Accordion type="single" collapsible className="mg-more">
            <AccordionItem value="history">
              <AccordionTrigger>
                What happens when a decision changes?
              </AccordionTrigger>
              <AccordionContent>
                <p>
                  Create a new decision that supersedes the old one. Keep the
                  earlier choice and reasoning.
                </p>
                <p>
                  Current decisions reference the current model. Superseded
                  decisions reference preserved history. Missing history is
                  reported; IDs are not reused.
                </p>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="documents">
              <AccordionTrigger>
                Specifications, guides and runbooks
              </AccordionTrigger>
              <AccordionContent>
                <p>
                  A specification states what must be true. A supporting
                  document explains a design or task. A runbook gives operating
                  or recovery instructions.
                </p>
                <p>
                  Supporting documents use relates_to to reference model items.
                  Keep unadopted options here until a decision is made.
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </section>
      )}

      {topic === "files" && (
        <section className="mg-reference-section">
          <ReferenceExplorer items={fileDetails} />
          <More title="Configuration, history and repository ownership">
            <p>
              .forge/project.yaml identifies the project and schema version.
              .forge/crawler.yaml configures source and test discovery.
            </p>
            <p>
              Track authored records in Git. Ignore .forge/local/. Generated
              indexes can be rebuilt from source and retained Git history.
            </p>
            <p>
              Keep secrets and test results out of model files. Execution and
              delivery records are separate from the documentation model.
            </p>
          </More>
        </section>
      )}

      {topic === "integrity" && (
        <section className="mg-reference-section">
          <ReferenceExplorer items={reviewDetails} />
          <Accordion type="single" collapsible className="mg-more">
            <AccordionItem value="ids">
              <AccordionTrigger>
                Stable IDs and typed references
              </AccordionTrigger>
              <AccordionContent>
                <p>
                  IDs are stable and unique per kind, such as
                  knowledge_repository. References add the kind:
                  component:knowledge_repository.
                </p>
                <p>
                  File moves preserve IDs. References must resolve to the
                  correct kind and owner. Unrelated replacements need new IDs.
                </p>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="freshness">
              <AccordionTrigger>
                Freshness and uncommitted changes
              </AccordionTrigger>
              <AccordionContent>
                <p>
                  updated_at records a change; reviewed_at and reviewed_revision
                  record a review and its commit. Uncommitted changes still need
                  review. A crawl does not count as a review.
                </p>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="extensions">
              <AccordionTrigger>
                Extensions and schema compatibility
              </AccordionTrigger>
              <AccordionContent>
                <p>
                  Extensions add project-specific fields to existing records.
                  Unknown extensions are preserved as unvalidated. They cannot
                  change core IDs, ownership or test links.
                </p>
                <p>
                  The model declares its schema version. Readers reject
                  unsupported versions.
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <div className="mg-boundary">
            <h3>Model records and test results</h3>
            <p>
              The model describes software and its relationships. Test results,
              jobs and delivery gates belong to execution systems.
            </p>
            <Link to="/get-started">
              Explore Setup <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}

const flowSteps = {
  container: [
    {
      name: "Web app",
      action: "Request the document",
      icon: Monitor,
      text: "A member opens a document. The web app sends the document ID and authenticated session to the API.",
      input: "Selected document ID",
      output: "Read-document request",
      next: "The Forge workspace helpers handles the request.",
    },
    {
      name: "Forge workspace helpers",
      action: "Check access and read",
      icon: Box,
      text: "The API checks project access and reads the document. Its component flow details the handler, access check and repository.",
      input: "Document ID and authenticated caller",
      output: "Knowledge response or access error",
      next: "Read from the JSON store only when access is allowed.",
    },
    {
      name: "JSON metadata store",
      action: "Retrieve the record",
      icon: Database,
      text: "The JSON store reads the document by ID and project. The API returns it to the web app.",
      input: "Project-scoped read",
      output: "Stored document record",
      next: "The member sees the document, or an error if it cannot be read.",
    },
  ],
  component: [
    {
      name: "Request handler",
      action: "Accept the request",
      icon: Layers,
      text: "The handler receives the document ID and caller, then requests an access check.",
      input: "Read-document request",
      output: "Document ID and caller context",
      next: "Run the access check.",
    },
    {
      name: "Access check",
      action: "Choose a path",
      icon: Layers,
      text: "Compare the caller’s project with the document’s project. Choose the allowed or denied path.",
      input: "Caller and document project",
      output: "Allowed or denied",
      next: "Allowed → repository. Otherwise → access error, with no document content.",
    },
    {
      name: "Knowledge repository",
      action: "Read within the project",
      icon: Layers,
      text: "Read the document by ID and project. The parent container flow shows the JSON store interaction.",
      input: "Document ID and project ID",
      output: "Document data for the response",
      next: "Return the document through the request handler.",
    },
  ],
};
function FlowReference() {
  const [level, setLevel] = useState("container");
  const [step, setStep] = useState(0);
  return (
    <section className="mg-reference-section flow-reference">
      <Tabs
        value={level}
        onValueChange={(value) => {
          setLevel(value);
          setStep(0);
        }}
        className="mg-explorer"
      >
        <TabsList aria-label="Flow detail">
          <TabsTrigger value="container">Across Containers</TabsTrigger>
          <TabsTrigger value="component">Inside the API</TabsTrigger>
          <TabsTrigger value="parallel">Parallel Work</TabsTrigger>
        </TabsList>
        <div className="reference-tab-stack">
          {(["container", "component"] as const).map((value) => (
            <TabsContent
              forceMount
              key={value}
              value={value}
              aria-hidden={level !== value}
              inert={level !== value}
            >
              <p className="mg-example-label">
                Forge Workspace example · Read a document
              </p>
              <p>
                {value === "container"
                  ? "A container flow describes behavior across containers. Reading a document involves the web app, Forge workspace helpers and JSON store."
                  : "A component flow describes collaboration within one container. It expands a container-flow step. Here, the Forge workspace helpers uses a handler, access check and repository."}
              </p>
              <div className="flow-step-picker" aria-label="Explore flow steps">
                {flowSteps[value].map((item, index) => (
                  <div key={item.name}>
                    <button
                      type="button"
                      aria-pressed={step === index}
                      onClick={() => setStep(index)}
                    >
                      <item.icon size={22} strokeWidth={1.4} />
                      <strong>{item.name}</strong>
                      <span>{item.action}</span>
                    </button>
                    {index < 2 && <ArrowRight size={18} aria-hidden="true" />}
                  </div>
                ))}
              </div>
              <StablePanels active={step}>
                {flowSteps[value].map((selected) => (
                  <article className="flow-step-explanation">
                    <h3>{selected.action}</h3>
                    <p>{selected.text}</p>
                    <Details
                      rows={[
                        ["Input", selected.input],
                        ["Output", selected.output],
                        ["Next", selected.next],
                      ]}
                    />
                  </article>
                ))}
              </StablePanels>
            </TabsContent>
          ))}
          <TabsContent
            forceMount
            value="parallel"
            aria-hidden={level !== "parallel"}
            inert={level !== "parallel"}
          >
            <p className="mg-example-label">
              Order example · Check before confirmation
            </p>
            <p>
              A fork starts parallel branches. A join waits for every branch
              before continuing.
            </p>
            <div className="flow-parallel" aria-label="Parallel order checks">
              <div>Prepare order</div>
              <span aria-hidden="true">↓ fork</span>
              <div className="flow-parallel-branches">
                <div>Check stock</div>
                <div>Check payment</div>
              </div>
              <span aria-hidden="true">↓ join</span>
              <div>Confirm order</div>
            </div>
            <p>
              Confirm the order once both checks finish. Model failure paths
              explicitly.
            </p>
          </TabsContent>
        </div>
      </Tabs>
      <More title="What the model records">
        <p>
          A flow records its trigger, inputs, outcomes and steps. Each step
          names its performer, data and known code. Arrows show progression, not
          necessarily direct calls.
        </p>
        <p>A component flow links to the container step it expands.</p>
      </More>
      <More title="Branches, loops and joins">
        <p>
          Conditions select a path; else is the default. Loops return to a named
          step. Terminal steps have no successor or fork.
        </p>
        <p>
          Every parallel branch must reach its join. Loops stay within their
          branch.
        </p>
        <p>Forge validates flow structure; it does not execute the flow.</p>
      </More>
    </section>
  );
}

type ReferenceItem = {
  name: string;
  action: string;
  icon: typeof Box;
  text: string;
  rows: string[][];
};
function ReferenceExplorer({ items }: { items: ReferenceItem[] }) {
  const [active, setActive] = useState(items[0].name);
  return (
    <Tabs
      value={active}
      onValueChange={setActive}
      className="mg-explorer reference-explorer"
    >
      <TabsList aria-label="Explore model connections">
        {items.map((item) => (
          <TabsTrigger key={item.name} value={item.name}>
            <item.icon size={18} strokeWidth={1.4} />
            {item.name}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="detail-panel-stack">
        {items.map((item) => (
          <TabsContent
            forceMount
            key={item.name}
            value={item.name}
            className="detail-panel"
            data-active={active === item.name}
            aria-hidden={active !== item.name}
            inert={active !== item.name}
          >
            <article className="mg-example">
              <h3>{item.action}</h3>
              <p>{item.text}</p>
              <Details rows={item.rows} />
            </article>
          </TabsContent>
        ))}
      </div>
    </Tabs>
  );
}

const decisionDetails: ReferenceItem[] = [
  {
    name: "Reason",
    action: "Keep projects isolated",
    icon: ShieldCheck,
    text: "The from reference identifies the item that motivates a decision. Here, it is the requirement to keep projects isolated.",
    rows: [
      ["From", "Requirement: project isolation"],
      ["Leads to", "Include the project ID in every document read."],
    ],
  },
  {
    name: "Decision",
    action: "Scope every read",
    icon: GitBranch,
    text: "A decision is an explained connection between two items. Its description records the choice and reasoning: every read includes the project ID to enforce isolation.",
    rows: [
      [
        "Chosen approach",
        "Enforce project scope in the data-access operation.",
      ],
      ["Connects", "The isolation requirement to read_document."],
    ],
  },
  {
    name: "Affected item",
    action: "Apply the choice in read_document",
    icon: Code2,
    text: "The to reference identifies the item affected by the decision. Here, read_document must filter by document ID and project ID.",
    rows: [
      ["To", "Code: read_document, owned by the knowledge repository"],
      [
        "Verification",
        "A cross-project test checks that no document content is returned.",
      ],
    ],
  },
];
const fileDetails: ReferenceItem[] = [
  {
    name: "Central model",
    action: "Describe the system",
    icon: Boxes,
    text: "Central records live in .forge/. Each container, cross-container flow and entity has its own YAML file. Each requirement and decision has its own Markdown file. System context stays in system.yaml.",
    rows: [
      [
        "Example files",
        ".forge/system.yaml, .forge/containers/<id>.yaml, .forge/entities/<id>.yaml, .forge/decisions/<id>.md",
      ],
      [
        "Edit when",
        "Adding a container, changing an entity or recording a design decision.",
      ],
      ["Feeds into", "The generated model, together with source annotations."],
    ],
  },
  {
    name: "Specifications",
    action: "State the required behavior",
    icon: FileText,
    text: "A specification file groups requirement references and shared design prose. Each requirement has its own Markdown file, with acceptance criteria in frontmatter and optional rationale in the body.",
    rows: [
      [
        "Example files",
        ".forge/specifications/knowledge_access.md and .forge/requirements/project_isolation.md",
      ],
      ["Edit when", "The behavior or acceptance conditions change."],
      [
        "Connects to",
        "The Forge workspace helpers, requirements, criteria and their verifying tests.",
      ],
    ],
  },
  {
    name: "Source & tests",
    action: "Describe the implementation",
    icon: Code2,
    text: "Source annotations describe components, code, component flows, data structures and storage mappings. Test annotations store verifies links to acceptance criteria.",
    rows: [
      [
        "Example files",
        "examples/forge_workspace/src/knowledge.py and tests/test_knowledge_access.py",
      ],
      [
        "Edit when",
        "Changing the read function, its responsibility or test coverage.",
      ],
      ["Feeds into", "The same generated model as the central files."],
    ],
  },
  {
    name: "Domain knowledge",
    action: "Document domain knowledge",
    icon: FileText,
    text: "Supporting documents are guides, explanations, glossaries and runbooks in .forge/knowledge/. Their relates_to references link them to model items. They are part of the central records.",
    rows: [
      ["Example file", ".forge/knowledge/knowledge_access_guide.md"],
      [
        "Connects to",
        "The isolation requirement and knowledge repository, through relates_to.",
      ],
      [
        "Keep current",
        "Cite external sources and update guidance when they change.",
      ],
    ],
  },
  {
    name: "Generated view",
    action: "Browse the merged model",
    icon: Layers,
    text: "The generated model combines central records and source annotations. Edit the source files, then regenerate the model.",
    rows: [
      ["Output", ".forge/local/model.json and derived indexes"],
      [
        "Version control",
        "Ignore .forge/local/; keep authored model files in Git.",
      ],
      [
        "Rebuild",
        "Generated views can be recreated. They are not another editing location.",
      ],
    ],
  },
];
const reviewDetails: ReferenceItem[] = [
  {
    name: "Reviewed",
    action: "Record the checked commit",
    icon: History,
    text: "A review records the exact Git commit checked. Here, the repository description was checked against read_document at commit A.",
    rows: [
      ["Known", "The documented meaning was checked against commit A."],
      ["Not established", "A review stamp does not prove that tests passed."],
    ],
  },
  {
    name: "Changed",
    action: "Identify relevant changes",
    icon: Code2,
    text: "An item needs review when its source or dependencies change after review. Here, read_document changed at commit B; its last review remains A.",
    rows: [
      ["Compare", "Current source against the recorded review revision."],
      [
        "Extraction",
        "Refreshes the model and links; does not create a new review.",
      ],
    ],
  },
  {
    name: "Review again",
    action: "Check the change and its links",
    icon: ShieldCheck,
    text: "Check the description and links against the changed code, correct them, then record the reviewed commit. Here, the new review records B.",
    rows: [
      [
        "Outcome",
        "A new review records commit B; earlier history remains available.",
      ],
      [
        "Missing review",
        "No metadata means no recorded review, not an automatic pass.",
      ],
    ],
  },
];
// @forge:code
// id: render_model_reference
// name: Render Model Reference
// description: Present canonical model concepts and illustrative record/flow details in expandable
//   panels.
// component: component:commercial_model_guide
// verification:
//   required: []
// @forge:end
