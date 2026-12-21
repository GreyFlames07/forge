import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArrowDown,
  ArrowRight,
  Check,
  Circle,
  FileCode2,
  GitBranch,
} from "lucide-react";

/** Interactive illustrative workbench. All records belong to one fictional change. */
export function ProjectPreview() {
  return (
    <section
      className="wrap product-example"
      id="project-example"
      aria-label="Explore an example Forge project"
    >
      <div className="project-workbench">
        <div className="workbench-top">
          <span>
            <GitBranch size={15} /> Notes / Export a customer’s notes
          </span>
        </div>
        <Tabs defaultValue="impact" className="workbench-tabs">
          <TabsList
            variant="line"
            aria-label="Explore Forge’s value"
            className="workbench-nav"
          >
            <TabsTrigger value="impact">Change Impact</TabsTrigger>
            <TabsTrigger value="handoff">Agent Handoff</TabsTrigger>
            <TabsTrigger value="readiness">Release Readiness</TabsTrigger>
          </TabsList>
          <TabsContent value="impact" className="workbench-content">
            <div className="workbench-explanation">
              <h3>
                Trace the export request.
                <br />
                <span>From the button to the worker.</span>
              </h3>
              <p>
                The export touches three source files. The API must check
                ownership before the worker reads a customer’s notes.
              </p>
              <div className="decision-note">
                Each export contains only the requesting customer’s notes.
              </div>
            </div>
            <div
              className="impact-map"
              aria-label="Export flow from interface to API to worker"
            >
              {[
                ["Web app", "Export button", "app/notes/export.tsx"],
                ["Notes API", "Check ownership", "api/exports.ts"],
                ["Export worker", "Build the download", "jobs/export-notes.ts"],
              ].map(([title, detail, source], i) => (
                <div className="flow-item" key={title}>
                  <div className="flow-node">
                    <span className="node-number">0{i + 1}</span>
                    <div>
                      <h4>{title}</h4>
                      <p>{detail}</p>
                      <code>{source}</code>
                    </div>
                    <FileCode2 size={16} />
                  </div>
                  {i < 2 && <ArrowDown size={18} className="flow-arrow" />}
                </div>
              ))}
            </div>
          </TabsContent>
          <TabsContent value="handoff" className="workbench-content">
            <div className="workbench-explanation">
              <h3>
                Resume from a saved checkpoint.
                <br />
                <span>See completed work and the next task.</span>
              </h3>
              <p>
                The endpoint and worker are implemented. The checkpoint records
                the access rule and asks the next agent to test it.
              </p>
              <div className="decision-note">
                Hand the completed implementation to independent verification.
              </div>
            </div>
            <div className="handoff-record">
              <div className="record-title">
                <FileCode2 size={16} />
                <span>Checkpoint / export-notes</span>
              </div>
              <dl>
                <div>
                  <dt>Outcome</dt>
                  <dd>Customers can download their own notes.</dd>
                </div>
                <div>
                  <dt>Completed</dt>
                  <dd>Export endpoint and worker implemented.</dd>
                </div>
                <div>
                  <dt>Preserve</dt>
                  <dd>Check ownership before creating a job.</dd>
                </div>
                <div>
                  <dt>Next agent</dt>
                  <dd>Verify cross-customer access is rejected.</dd>
                </div>
              </dl>
            </div>
          </TabsContent>
          <TabsContent value="readiness" className="workbench-content">
            <div className="workbench-explanation">
              <h3>
                Check what has been tested.
                <br />
                <span>Find what still blocks deployment.</span>
              </h3>
              <p>
                The export test passed for this commit. The customer-isolation
                test is missing, and production deployment has not been
                approved.
              </p>
              <div className="decision-note">
                Run the access-isolation test against revision a1b2c3 before
                requesting approval.
              </div>
            </div>
            <div className="readiness-record">
              <div className="record-title">
                <GitBranch size={16} />
                <span>a1b2c3 / staging</span>
                <span className="pending-status">Needs evidence</span>
              </div>
              <div className="evidence-row">
                <Check size={17} />
                <span>Export file contains expected notes</span>
                <small>Passed</small>
              </div>
              <div className="evidence-row">
                <Circle size={15} />
                <span>Other customers’ notes stay private</span>
                <small>Missing</small>
              </div>
              <div className="evidence-row">
                <Circle size={15} />
                <span>Production deployment approved</span>
                <small>Not requested</small>
              </div>
              <div className="release-gate">
                <span>Production release</span>
                <strong>
                  Not ready <ArrowRight size={16} />
                </strong>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </section>
  );
}

export function ValueArtifact({
  kind,
}: {
  kind: "impact" | "handoff" | "evidence";
}) {
  if (kind === "impact")
    return (
      <div className="value-artifact">
        <div className="mini-flow">
          <span>Web app</span>
          <ArrowRight size={14} />
          <span>API</span>
          <ArrowRight size={14} />
          <span>Worker</span>
        </div>
        <div className="mini-rule">Access rule: export only your own notes</div>
      </div>
    );
  if (kind === "handoff")
    return (
      <div className="value-artifact">
        <div className="mini-checkpoint">
          <Check size={15} />
          <span>Implementation checkpoint saved</span>
        </div>
        <div className="mini-rule">Next: verify customer isolation</div>
      </div>
    );
  return (
    <div className="value-artifact">
      <div className="mini-checkpoint">
        <Check size={15} />
        <span>Export contract passed</span>
      </div>
      <div className="mini-rule">
        <Circle size={12} /> Access-isolation evidence missing
      </div>
    </div>
  );
}

// @forge:code
// id: render_project_preview
// name: Render Project Preview
// description: Present a fictional change and its linked illustrative artifacts; no live repository
//   is queried.
// component: component:commercial_model_guide
// @forge:end
