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
    description: "Instructions and workflows for your coding agent.",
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
    description: "A web application you run on your infrastructure.",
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
          You and your coding agent can use the CLI to set up projects, run
          custom scripts, tests and deployments, and inspect the results. Trace
          model records back to the code to investigate errors and understand
          what a change affects.
        </p>
        <CliDemo />
      </section>
      <section className="wrap section" id="product-skills">
        <h2>Skills for your coding agent.</h2>
        <p className="toolkit-intro">
          Forge skills enable your coding agent to work with the model and CLI
          to plan changes, trace dependencies, record architecture decisions and
          investigate failures. They guide it through building and checking the
          code while keeping the model up to date.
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
          Explore the model <ArrowRight size={16} />
        </Link>
      </section>
      <section className="wrap section" id="product-dashboard">
        <h2>A dashboard on your infrastructure.</h2>
        <p className="toolkit-intro">
          Review your software in one place. See how the system fits together
          and follow its architecture, requirements, decisions, code and test
          evidence without piecing them together across files. Use those links
          to understand a change and check the reasoning behind it.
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
              Run the CLI and dashboard where you work, on your machine or
              infrastructure, with your choice of coding agent.
            </p>
          </div>
          <div>
            <h3>On the Forge website</h3>
            <p>
              Manage your account and subscription here. Set up projects from
              your development environment without registering each one online.
            </p>
          </div>
        </div>
        <Link className="text-link section-link" to="/ownership" viewTransition>
          Understand ownership <ArrowRight size={16} />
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
// @forge:end
