import { SITE_PATHS, siteAsset } from "./site-routes";
import { HeroTitle } from "@/components/hero-title";
import { ModelDiagram } from "@/components/model-diagram";
import { ProductToolkit } from "@/components/product-toolkit";
import { ThemeToggle } from "@/components/theme-toggle";
import { ModelGuide } from "@/components/model-guide";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Route, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Link, NavLink } from "@/components/navigation";
import { ArrowRight, Copy, Menu, X, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Illustration } from "@/components/illustration";
import { legalPages } from "@/lib/legal";

const primaryLinks = [
  ["Product", "/product"],
  ["Model", "/model"],
  ["Ownership", "/ownership"],
  ["Open Source", "/open-source"],
];
function CTA({
  to = "/get-started",
  children = "Get Started",
  light = false,
}: {
  to?: string;
  children?: ReactNode;
  light?: boolean;
}) {
  return (
    <Button asChild className={light ? "light-button" : ""}>
      <Link viewTransition to={to}>
        {children}
      </Link>
    </Button>
  );
}
function TextLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link viewTransition className="text-link" to={to}>
      {children}
      <ArrowUpRight size={14} />
    </Link>
  );
}
function Heading({ first, second }: { first: string; second?: string }) {
  return (
    <h2>
      {first}
      {second && (
        <>
          <br />
          <span>{second}</span>
        </>
      )}
    </h2>
  );
}
function PageHero({
  first,
  second,
  children,
}: {
  first: string;
  second?: string;
  children?: ReactNode;
}) {
  return (
    <section className="page-hero wrap">
      <HeroTitle first={first} second={second} />
      {children && <p className="intro">{children}</p>}
    </section>
  );
}
function Logo() {
  return (
    <span className="logo" role="img" aria-label="Forge">
      <svg
        viewBox="-12 -8 152 196"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="8"
        strokeLinejoin="round"
      >
        <path d="M4 11.5 64 51.5 4 91.5ZM124 11.5 64 51.5 124 91.5Z" />
        <path d="M54 86.5h20v55H54z" fill="var(--logo-paper)" />
        <circle cx="64" cy="156.5" r="15" fill="var(--logo-paper)" />
        <circle cx="64" cy="51.5" r="42.5" fill="var(--logo-paper)" />
      </svg>
      <span>Forge</span>
    </span>
  );
}
function Header() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => setOpen(false), [pathname]);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const active = nav.querySelector<HTMLElement>('a[aria-current="page"]');
      nav.style.setProperty("--header-underline-opacity", active ? "1" : "0");
      if (active) {
        nav.style.setProperty("--header-underline-x", `${active.offsetLeft}px`);
        nav.style.setProperty(
          "--header-underline-width",
          `${active.offsetWidth}px`,
        );
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [pathname]);
  return (
    <header className="site-header wrap">
      <Link viewTransition to="/" aria-label="Forge Home">
        <Logo />
      </Link>
      <nav ref={navRef} className="desktop-nav" aria-label="Main navigation">
        {primaryLinks.map(([label, to]) => (
          <NavLink viewTransition key={to} to={to}>
            {label}
          </NavLink>
        ))}
        <span className="header-nav-indicator" aria-hidden="true" />
      </nav>
      <div className="header-actions">
        <ThemeToggle />
        <CTA />
        <Button
          variant="ghost"
          className="menu-toggle"
          aria-label={open ? "Close Menu" : "Open Menu"}
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </Button>
      </div>
      {open && (
        <nav
          id="mobile-nav"
          className="mobile-nav"
          aria-label="Mobile navigation"
        >
          {[...primaryLinks, ["Get Started", "/get-started"]].map(
            ([label, to]) => (
              <Link viewTransition key={to} to={to}>
                {label}
              </Link>
            ),
          )}
        </nav>
      )}
    </header>
  );
}
function Footer() {
  return (
    <footer>
      <div className="wrap footer-top">
        <div className="footer-brand">
          <Link viewTransition to="/" aria-label="Forge Home">
            <Logo />
          </Link>
          <h2>
            Software, understood.
            <br />
            <span>From first idea to what’s next.</span>
          </h2>
          <div className="footer-brand-actions">
            <Link
              viewTransition
              className="footer-get-started"
              to="/get-started"
            >
              Get Started
            </Link>
            <span className="footer-copyright">
              © {new Date().getFullYear()} Forge
            </span>
          </div>
        </div>
        <div className="footer-column">
          <p>Product</p>
          {[...primaryLinks, ["Get Started", "/get-started"]].map(
            ([label, to]) => (
              <Link viewTransition key={to} to={to}>
                {label}
              </Link>
            ),
          )}
        </div>
        <div className="footer-column">
          <p>Resources</p>
          <Link viewTransition to="/get-started">
            Installation Guide
          </Link>
          <Link viewTransition to="/status">
            Release Status
          </Link>
          <Link viewTransition to="/support">
            Contact & Support
          </Link>
        </div>
        <div className="footer-column">
          <p>Your project</p>
          <Link viewTransition to="/open-source">
            Open Source
          </Link>
          <a
            href={
              import.meta.env.VITE_FORGE_SOURCE_URL ||
              "https://github.com/GreyFlames07/forge"
            }
          >
            Source Code
          </a>
          <Link viewTransition to="/privacy">
            Privacy
          </Link>
          <Link viewTransition to="/terms">
            Product Terms
          </Link>
        </div>
      </div>
    </footer>
  );
}
function Home() {
  const [selectedRecord, setSelectedRecord] = useState(0);
  return (
    <>
      <section className="minimal-home wrap">
        <HeroTitle
          first="Build with agents."
          second="Understand your software."
        />
        <p>
          A local architecture model that connects requirements, decisions and
          source code. Give your coding agent a focused map of what matters
          before it makes a change.
        </p>
        <CTA to="/product">
          Explore Forge <ArrowRight size={16} />
        </CTA>
        <div
          className="hero-model-diagram"
          role="group"
          aria-label="Forge connects requirements, architecture, decisions, source code and verification design"
        >
          <ModelDiagram
            topic="overview"
            example={false}
            selected={selectedRecord}
            onSelect={setSelectedRecord}
          />
        </div>
      </section>
      <section className="wrap home-explainer">
        <h2>
          Keep the why
          <br />
          with the code.
        </h2>
        <div>
          <p>
            Architecture notes and requirements are easy to lose track of when
            they live apart from the implementation.
          </p>
          <p>
            Forge links them to the code they describe. You and your agent can
            follow those links to understand a decision, find what a change
            affects and see which tests cover it.
          </p>
          <TextLink to="/model">Explore the Model</TextLink>
        </div>
      </section>
      <section className="wrap home-explainer">
        <h2>
          Four parts.
          <br />
          One way to work.
        </h2>
        <div>
          <dl className="home-tool-list">
            <div>
              <dt>CLI</dt>
              <dd>
                Discover relevant model and source files, then invoke your
                project’s canonical test and deployment scripts.
              </dd>
            </div>
            <div>
              <dt>Agent skills</dt>
              <dd>
                Guide your agent through requirements, architecture and model
                maintenance.
              </dd>
            </div>
            <div>
              <dt>Software model</dt>
              <dd>
                Connect the architecture, requirements and decisions behind your
                implementation.
              </dd>
            </div>
            <div>
              <dt>Dashboard</dt>
              <dd>
                Explore architecture, requirements, decisions and authored test
                mappings in a read-only local viewer.
              </dd>
            </div>
          </dl>
          <TextLink to="/product">See the Toolkit</TextLink>
        </div>
      </section>
      <section className="wrap home-explainer home-last">
        <h2>
          Built around
          <br />
          your environment.
        </h2>
        <div>
          <p>
            Keep your coding agent, repository and infrastructure. Your model
            stays with your code. The CLI and read-only viewer run locally,
            without a Forge account or hosted service.
          </p>
          <TextLink to="/ownership">Understand Ownership</TextLink>
        </div>
      </section>
    </>
  );
}

function Product() {
  return (
    <>
      <PageHero
        first="Your software model."
        second="Context for your coding agent."
      >
        Forge connects architecture, requirements and decisions to source code.
        Use its local CLI and viewer to understand a change, give your agent
        focused context and invoke your project’s existing test and deployment
        scripts.
      </PageHero>
      <ProductToolkit />
      <section className="wrap section closing">
        <Heading first="Add Forge to your development environment." />
        <CTA />
      </section>
    </>
  );
}
function Model() {
  return <ModelGuide />;
}
function Ownership() {
  return (
    <>
      <PageHero
        first="Your code and project data stay on your infrastructure."
        second=""
      >
        Your repository stores architecture, requirements and design. Forge runs
        without an account, activation or subscription.
      </PageHero>
      <section className="wrap first-section">
        <div className="two-columns boundary-tables">
          {[
            {
              title: "On your side",
              rows: [
                ["Repository", "Code, model, annotations and decisions"],
                [
                  "Infrastructure",
                  "Local viewer, architecture records and source annotations",
                ],
                ["Native tools", "Test reports, deployment logs and artifacts"],
                ["Tools", "Agent, CI and cloud credentials"],
              ],
            },
            {
              title: "Your choices",
              rows: [
                ["Installation", "No account or activation required"],
                ["Updates", "Download only when you choose to upgrade"],
                ["Providers", "Your agent and infrastructure remain separate"],
                ["Support", "Information you choose to share"],
              ],
            },
          ].map((table) => (
            <div key={table.title}>
              <p className="table-label">{table.title}</p>
              {table.rows.map(([a, b]) => (
                <div className="boundary-row" key={a}>
                  <h3>{a}</h3>
                  <p>{b}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
      <section className="wrap section split-feature">
        <div>
          <Heading first="Run the dashboard locally." second="" />
          <p>
            The read-only viewer runs on your workstation and reads the
            repository you choose. Explore the model through your browser on
            loopback.
          </p>
          <TextLink to="/get-started">View Installation Steps</TextLink>
        </div>
        <Illustration kind="ownership" />
      </section>
      <section className="wrap section">
        <Heading first="Hosting and data questions" />
        <FAQ
          items={[
            [
              "Does Forge receive my source code?",
              "The local workbench reads your repository on your infrastructure. Forge has no account service or licence checks. Your chosen agent and infrastructure providers have their own data terms.",
            ],
            [
              "Does Forge need an internet connection?",
              "Installation and upgrades download release bundles. Local modeling and the dashboard do not require a Forge service. Your chosen agents and integrations may require connectivity.",
            ],
            [
              "What happens if I leave?",
              "Your repository, scripts and customer-hosted artifacts remain yours. The installed software continues to run without a subscription. Keep your repository and infrastructure available for access to your artifacts.",
            ],
            [
              "Is the product certified or guaranteed secure?",
              "Forge does not guarantee that generated code or infrastructure is secure. Review access controls, verify changes and maintain backups for your deployment.",
            ],
          ]}
        />
      </section>
    </>
  );
}
function FAQ({ items }: { items: string[][] }) {
  return (
    <Accordion type="single" collapsible className="faq">
      {items.map(([q, a], i) => (
        <AccordionItem key={q} value={String(i)}>
          <AccordionTrigger>{q}</AccordionTrigger>
          <AccordionContent>{a}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
function installationCommands(): Record<string, string> {
  const installer = siteAsset("install.sh");
  const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
  const url = /^[A-Za-z0-9:/._%\[\]-]+$/.test(installer)
    ? installer
    : quote(installer);
  return {
    cli: `bash -o pipefail -c ${quote(`curl -fsSL ${url} | sh`)}`,
    agent:
      "# Set up your coding agent\n# After installing Forge, run in your repository\nforge init --agent codex\nforge doctor\nforge launch\n# Or choose --agent claude",
  };
}
function InstallCode({
  mode,
  available,
}: {
  mode: string;
  available: boolean;
}) {
  const commands = installationCommands();
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(commands[mode]);
      setMessage("Copied");
    } catch {
      setMessage("Clipboard unavailable. Select and copy the text below.");
    }
  }
  return (
    <div className="code-panel">
      <div>
        <span>{mode === "agent" ? "Coding Agent" : "Local CLI"} · setup</span>
        <Button
          variant="ghost"
          onClick={copy}
          aria-label="Copy Installation Steps"
          disabled={mode === "cli" && !available}
        >
          <Copy size={14} />
          {message === "Copied" ? "Copied" : "Copy"}
        </Button>
      </div>
      <pre>
        <code>{commands[mode]}</code>
      </pre>
      <p role="status">{message}</p>
    </div>
  );
}
function GetStarted() {
  const [available, setAvailable] = useState(false);
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(siteAsset("distribution.json"), {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((value) => {
        if (!controller.signal.aborted) setAvailable(value?.available === true);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false);
      });
    return () => controller.abort();
  }, []);
  const [method, setMethod] = useState("cli");
  return (
    <>
      <header className="wrap compact-page-title">
        <h1>Get started</h1>
      </header>
      <section className="wrap first-section">
        <div className="setup-grid">
          <div>
            <h3>What you’ll need</h3>
            <p>
              Use macOS or Linux with an internet connection and the standard
              Bash, curl and archive tools. Forge includes its runtime,
              dashboard and skills; you do not need to install Python or manage
              package files.
            </p>
          </div>
          <Tabs value={method} onValueChange={setMethod}>
            <TabsList aria-label="Installation method">
              <TabsTrigger value="cli">CLI</TabsTrigger>
              <TabsTrigger value="agent">Coding Agent</TabsTrigger>
            </TabsList>
            <div className="installation-panels">
              {Object.keys(installationCommands()).map((mode) => (
                <TabsContent
                  key={mode}
                  value={mode}
                  forceMount
                  inert={method !== mode}
                  aria-hidden={method !== mode}
                >
                  <InstallCode mode={mode} available={available} />
                </TabsContent>
              ))}
            </div>
          </Tabs>
          {!available && (
            <p role="status">
              {checking
                ? "Checking installer availability…"
                : "The customer installer has not been published on this website yet."}
            </p>
          )}
        </div>
      </section>
      <section className="wrap section setup-grid">
        <div>
          <Heading first="Keep Forge up to date." />
        </div>
        <div>
          <p>
            Run <code>forge upgrade</code> to install the latest verified
            release. A failed download or runtime check leaves your working
            version in place.
          </p>
          <p>
            In each project, <code>forge update skills</code> refreshes its
            agent guidance with conflict detection.
          </p>
          <p>
            Run <code>forge uninstall</code> to remove the application. Your
            projects, agent skills and existing customer files stay in place.
          </p>
        </div>
      </section>
      <section className="wrap section setup-grid">
        <div>
          <Heading first="Use your repository." />
        </div>
        <div>
          <p>
            After installing, open a new terminal and enter your repository. Run{" "}
            <code>forge init</code>, <code>forge doctor</code> and{" "}
            <code>forge launch</code>. Forge creates a <code>.forge/</code>{" "}
            model without overwriting existing records. The dashboard opens
            locally in your browser.
          </p>
          <p>
            Use <code>forge check</code> to validate the model and{" "}
            <code>forge context --task "your task"</code> to find relevant
            files, requirements and decisions. Expand individual records with{" "}
            <code>forge model show REF</code>.
          </p>
          <p>
            List existing script targets with <code>forge test --list</code> and{" "}
            <code>forge deploy --list</code>. Run an explicit target with{" "}
            <code>forge test TARGET -- ARGS</code> or{" "}
            <code>forge deploy TARGET -- ARGS</code>. Native tools own reports
            and release controls; the viewer displays architecture and design.
          </p>
        </div>
      </section>
      <section className="wrap section">
        <p className="toolkit-intro">
          Command examples describe the current source implementation.
          Downloaded releases may lag. Check <code>forge --help</code> and the
          installed command help before using these interfaces with an existing
          project. Older scripts that require the retired runner protocol need
          adapting before they work with the direct test and deployment
          commands.
        </p>
        <FAQ
          items={[
            [
              "How do I set up Forge?",
              "Choose the CLI or coding-agent workflow above. Initialize your repository and run the setup checks before opening the local workbench.",
            ],
            [
              "Which agents and environments are supported?",
              "Use Forge through agent skills, the CLI or your own CI scripts. Run the setup checks in your environment and contact support for compatibility guidance.",
            ],
            [
              "Can I use an existing project?",
              "Yes. Start in your existing repository and introduce the model incrementally. Review the generated context alongside the code you already maintain.",
            ],
          ]}
        />
      </section>
    </>
  );
}
function OpenSource() {
  return (
    <>
      <PageHero first="Open source." second="Run it on your terms.">
        Forge is free to use under the MIT licence. Install the CLI, agent
        skills and dashboard without an account, activation or subscription.
      </PageHero>
      <section className="wrap section first-section two-columns">
        <div>
          <Heading first="Your repository. Your infrastructure." />
          <p>
            Keep your model, evidence and execution history with your project.
            Local use does not depend on a Forge account service.
          </p>
          <CTA />
        </div>
        <div>
          <h3>Your operating costs</h3>
          <p>
            Your coding agent, CI and hosting providers have their own terms and
            costs. Forge does not bill you for projects or installations.
          </p>
        </div>
      </section>
    </>
  );
}
const info: Record<
  string,
  {
    first: string;
    second: string;
    intro: string;
    rows: string[][];
  }
> = {
  ...legalPages,
  status: {
    first: "Installation and version checks",
    second: "",
    intro:
      "Check your installation, review compatibility and get help with an upgrade.",
    rows: [
      [
        "Installation health",
        "Run forge doctor from your project to check configuration and identify setup issues.",
      ],
      [
        "Version compatibility",
        "Check your CLI, workbench and agent skills together before upgrading. Verify changes in a separate environment before applying them to production.",
      ],
      [
        "Release support",
        "Contact support with your version, environment and the steps that reproduce an issue. Remove credentials and sensitive data from any logs you share.",
      ],
    ],
  },
};
function Info({ kind }: { kind: string }) {
  const page = info[kind];
  return (
    <>
      <PageHero first={page.first} second={page.second}>
        {page.intro}
      </PageHero>
      <section className="wrap section first-section">
        <div className="editorial-rows">
          {page.rows.map(([a, b]) => (
            <div key={a}>
              <h3>{a}</h3>
              <p>{b}</p>
            </div>
          ))}
        </div>
        <div className="section-link">
          <TextLink to="/support">Questions About Forge</TextLink>
        </div>
      </section>
    </>
  );
}
function Support() {
  return (
    <>
      <PageHero first="Contact & Support" />
      <section className="wrap section first-section support-layout">
        <div>
          <h3>Help with your installation.</h3>
          <p>
            Check your version, environment and the steps that reproduce an
            issue. Keep credentials and sensitive project data out of diagnostic
            information.
          </p>
          <TextLink to="/status">Current Release Status</TextLink>
        </div>
        <div role="status">
          <h3>Contact channel not yet available.</h3>
          <p>
            Support and privacy-request delivery have not been configured. This
            page does not collect or send messages. A verified contact will be
            provided before commercial launch.
          </p>
          <TextLink to="/get-started">Installation Guide</TextLink>
        </div>
      </section>
    </>
  );
}
function ScrollAndTitle() {
  const { pathname, hash } = useLocation();
  const previousPath = useRef(pathname);
  useLayoutEffect(() => {
    document.title = `Forge: ${pathname === "/" ? "Architecture, requirements and design" : pathname.slice(1).replaceAll("-", " ")}`;
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView({
        behavior:
          previousPath.current === pathname &&
          !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
            ? "smooth"
            : "instant",
      });
    } else window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    previousPath.current = pathname;
    // Rubber-band scrolling uses the solid document canvas, not its gradient.
    const updateCanvas = () => {
      const footer = document.querySelector("footer");
      const atFooter =
        window.scrollY > 0 &&
        footer !== null &&
        footer.getBoundingClientRect().top < window.innerHeight;
      document.documentElement.style.setProperty(
        "--canvas-background",
        atFooter ? "var(--inverse-background)" : "var(--background)",
      );
    };
    updateCanvas();
    window.addEventListener("scroll", updateCanvas, { passive: true });
    window.addEventListener("resize", updateCanvas);
    return () => {
      window.removeEventListener("scroll", updateCanvas);
      window.removeEventListener("resize", updateCanvas);
    };
  }, [pathname, hash]);
  return null;
}
export default function App() {
  return (
    <>
      <ScrollAndTitle />
      <a className="skip-link" href="#main">
        Skip to Content
      </a>
      <Header />
      <main id="main" className="page-content">
        <Outlet />
      </main>
      <Footer />
    </>
  );
}

export const pageRoutes = (
  <>
    <Route path={SITE_PATHS.home} element={<Home />} />
    <Route path={SITE_PATHS.product} element={<Product />} />
    <Route path={SITE_PATHS.model} element={<Model />} />
    <Route path={SITE_PATHS.ownership} element={<Ownership />} />
    <Route path={SITE_PATHS.install} element={<GetStarted />} />
    <Route path={SITE_PATHS.source} element={<OpenSource />} />
    {Object.keys(info).map((kind) => (
      <Route key={kind} path={`/${kind}`} element={<Info kind={kind} />} />
    ))}
    <Route path={SITE_PATHS.support} element={<Support />} />
    <Route
      path="*"
      element={
        <>
          <PageHero first="Page not found." second="">
            We couldn’t find that page.
          </PageHero>
          <div className="wrap section first-section">
            <CTA to="/">Return Home</CTA>
          </div>
        </>
      }
    />
  </>
);
// @forge:component
// id: commercial_site
// name: Commercial Site
// description: Route public product, open-source and installation pages; the support form remains
//   a local prototype.
// container: container:commercial_browser
// responsibilities:
// - Route public product, open-source and installation pages; the support form remains a local prototype.
// verification:
//   required: []
// @forge:end
// @forge:code
// id: route_commercial_site
// name: Route Commercial Site
// description: Render public product, open-source and installation routes without accounts; support
//   submissions use a local mock.
// component: component:commercial_site
// verification:
//   required: []
// @forge:end
