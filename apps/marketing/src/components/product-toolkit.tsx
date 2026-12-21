import { CliDemo, SkillsDemo, DashboardDemo } from "./product-demos";
import {
  Terminal,
  Files,
  Blocks,
  BookOpen,
  Monitor,
  ArrowRight,
  Code2,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "@/components/navigation";

function Record({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="toolkit-record">
      <div className="toolkit-record-title">
        {icon}
        <span>{title}</span>
      </div>
      {children && <p>{children}</p>}
    </div>
  );
}
const parts = [
  {
    id: "cli",
    icon: <Terminal />,
    title: "CLI",
    description: "A command-line application for your development environment.",
  },
  {
    id: "skills",
    icon: <BookOpen />,
    title: "Agent skills",
    description: "Architecture and model guidance for your coding agent.",
  },
  {
    id: "model",
    icon: <Blocks />,
    title: "Software model",
    description: "Structured records and annotations stored with your code.",
  },
  {
    id: "dashboard",
    icon: <Monitor />,
    title: "Dashboard",
    description: "A local web application for exploring your project.",
  },
];
export function ProductToolkit() {
  return (
    <div className="product-toolkit">
      <section className="wrap first-section" aria-labelledby="toolkit-heading">
        <h2 id="toolkit-heading">What comes with Forge.</h2>
        <div className="toolkit-overview">
          {parts.map((part) => (
            <Link
              to={`#product-${part.id}`}
              viewTransition={false}
              key={part.id}
            >
              <Record icon={part.icon} title={part.title}>
                {part.description}
              </Record>
              <span className="toolkit-explore">
                <ArrowRight size={16} aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>
      <section className="wrap section" id="product-cli">
        <h2>A CLI in your development environment.</h2>
        <p className="toolkit-intro">
          Use forge context to find the files, requirements and decisions
          relevant to a task. Read more only where needed, validate the model,
          then use forge test and forge deploy to invoke your project’s
          canonical scripts with their native output and exit status.
        </p>
        <CliDemo />
      </section>
      <section className="wrap section" aria-labelledby="agent-context-heading">
        <h2 id="agent-context-heading">
          Give agents a map, then let them read.
        </h2>
        <div className="editorial-rows">
          <div>
            <h3>Discover relevant context</h3>
            <p>
              <code>forge context --task "your task" --limit 12</code> returns a
              compact index of architecture, requirements, decisions and
              scripts, with file and line pointers, relevance reasons and
              coverage limits.
            </p>
          </div>
          <div>
            <h3>Read the details that matter</h3>
            <p>
              Follow source pointers or use <code>forge model show REF</code>.
              Containers, flows, entities, requirements and decisions live in
              individual files so the agent can read one record at a time.
            </p>
          </div>
          <div>
            <h3>Use one CLI for project scripts</h3>
            <p>
              <code>forge test --list</code> and{" "}
              <code>forge deploy --list</code> list existing targets. Invoke one
              with <code>forge test TARGET -- ARGS</code> or{" "}
              <code>forge deploy TARGET -- ARGS</code>. Output and exit status
              come directly from the native script.
            </p>
          </div>
        </div>
      </section>
      <section className="wrap section" id="product-skills">
        <h2>Skills for your coding agent.</h2>
        <p className="toolkit-intro">
          Forge skills enable your coding agent to work with the model and CLI
          to plan changes, trace dependencies, record architecture decisions and
          review design. They help keep the model consistent with source while
          external tools own implementation and execution.
        </p>
        <SkillsDemo />
      </section>
      <section className="wrap section" id="product-model">
        <h2>A software model stored with your code.</h2>
        <p className="toolkit-intro">
          Architecture and requirements should be part of the software, not
          notes in a separate repository that your agent has to find and
          interpret. Forge connects them directly to your code, alongside
          decisions, data and tests. You and your agent can follow those links
          to understand why the code exists and what needs to change with it.
        </p>
        <div
          className="toolkit-canvas"
          role="group"
          aria-label="Central records and source annotations form the software model"
        >
          <div className="toolkit-model">
            <div className="toolkit-boundary">
              <h3>
                <Files size={20} /> .forge/
              </h3>
              <div className="toolkit-record-grid">
                {[
                  "Architecture",
                  "Business entities",
                  "Requirements",
                  "Decisions",
                  "Domain knowledge",
                ].map((title) => (
                  <Record key={title} icon={<BookOpen />} title={title} />
                ))}
              </div>
            </div>
            <div className="toolkit-boundary">
              <h3>
                <Code2 size={20} /> Attached directly to code
              </h3>
              <div className="toolkit-record-grid">
                {[
                  "Components and code",
                  "Data structures",
                  "Storage mappings",
                  "Flows",
                  "Test links",
                ].map((title) => (
                  <Record key={title} icon={<Code2 />} title={title} />
                ))}
              </div>
            </div>
          </div>
        </div>
        <Link className="text-link section-link" to="/model" viewTransition>
          Explore the Model <ArrowRight size={16} />
        </Link>
      </section>
      <section className="wrap section" id="product-dashboard">
        <h2>A dashboard in your development environment.</h2>
        <p className="toolkit-intro">
          Explore how the system fits together in a read-only local viewer.
          Follow architecture, requirements, decisions, code and authored test
          mappings to understand a change and its design rationale.
        </p>
        <DashboardDemo />
      </section>
      <section className="wrap section">
        <h2>Your project stays in your environment.</h2>
        <div className="editorial-rows">
          <div>
            <h3>In your repository</h3>
            <p>
              Keep code, model records and agent instructions in the same Git
              history. Review and roll back changes together.
            </p>
          </div>
          <div>
            <h3>In your environment</h3>
            <p>
              Run the CLI and local dashboard on your machine, with your choice
              of coding agent.
            </p>
          </div>
          <div>
            <h3>With your existing tools</h3>
            <p>
              Use Forge from your coding agent, CI or a factory such as
              OpenInspect. Those tools own task execution and scheduling. Forge
              supplies model context and a common CLI for project scripts.
            </p>
          </div>
        </div>
        <Link className="text-link section-link" to="/ownership" viewTransition>
          Understand Ownership <ArrowRight size={16} />
        </Link>
      </section>
    </div>
  );
}
// @forge:code
// id: render_product_toolkit
// name: render product toolkit
// description: Present product tools and their interactive demonstrations.
// component: component:commercial_site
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
