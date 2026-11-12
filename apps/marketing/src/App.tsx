import { ModelDiagram } from "@/components/model-diagram";
import { ProductToolkit } from "@/components/product-toolkit";
import { CliAuthorizePage } from "@/components/cli-authorization";
import {
  loadPlans,
  formatPrice,
  type Plan,
  type BillingCycle,
} from "@/lib/accounts";
import {
  IdentityProvider,
  useIdentity,
  AuthPage,
  AuthCallback,
  AccountPage,
} from "@/components/accounts";
import { ThemeToggle } from "@/components/theme-toggle";
import { ModelGuide } from "@/components/model-guide";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Route,
  Outlet,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Link, NavLink } from "@/components/navigation";
import { ArrowRight, Check, Copy, Menu, X, ArrowUpRight } from "lucide-react";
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
  ["Pricing", "/pricing"],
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
      <h1>
        {first}
        {second && (
          <>
            <br />
            <span>{second}</span>
          </>
        )}
      </h1>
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
  const { session } = useIdentity();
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
        <Link
          viewTransition
          className="signin-link"
          to={session ? "/account" : "/sign-in"}
        >
          {session ? "Your Account" : "Sign In"}
        </Link>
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
          {[
            ...primaryLinks,
            ["Get Started", "/get-started"],
            [
              session ? "Your Account" : "Sign In",
              session ? "/account" : "/sign-in",
            ],
          ].map(([label, to]) => (
            <Link viewTransition key={to} to={to}>
              {label}
            </Link>
          ))}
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
          <Link viewTransition to="/sign-up">
            Create an Account
          </Link>
          <Link viewTransition to="/sign-in">
            Sign In
          </Link>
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
        <h1>
          Build with agents.
          <br />
          <span>Understand your software.</span>
        </h1>
        <p>
          A development toolkit that connects your architecture, requirements
          and decisions to the code you and your agents build.
        </p>
        <CTA to="/product">
          Explore Forge <ArrowRight size={16} />
        </CTA>
        <div
          className="hero-model-diagram"
          role="group"
          aria-label="Forge connects requirements, architecture, decisions, agents, code, tests, run history and deployments"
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
                Run your scripts and tests, inspect results and trace records
                back to code.
              </dd>
            </div>
            <div>
              <dt>Agent skills</dt>
              <dd>
                Guide your agent through planning, building and debugging with
                the model.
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
                Review the system and follow its links to code and evidence in
                one place.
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
            stays with your code, and the CLI and dashboard run where you
            choose.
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
        first="A development toolkit."
        second="For people and coding agents."
      >
        Forge combines a CLI, agent skills, a software model and a local
        dashboard. Install it in your development environment to describe, build
        and review software with your existing tools.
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
        Your repository stores the model. Your infrastructure stores run history
        and test results. Forge’s account service manages your subscription and
        licence.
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
                  "Dashboard, runtime state and audit history",
                ],
                ["Storage", "Test evidence, logs and artifacts"],
                ["Tools", "Agent, CI and cloud credentials"],
              ],
            },
            {
              title: "At Forge",
              rows: [
                ["Account", "Identity, subscription and CLI access"],
                ["Subscription", "Plan, billing and renewal status"],
                ["Installation", "Licence and product-version identifiers"],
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
            The dashboard runs on your workstation and reads the repository you
            choose. Hosted and shared dashboard access is deferred.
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
              "Account & billing does not require your source code, model snapshots, operational logs or deployment credentials for ordinary licence checks. Your chosen agent and infrastructure providers have their own data terms.",
            ],
            [
              "Does the subscription require connectivity?",
              "Paid features use your account licence. Connect periodically to refresh access and manage your subscription from your account.",
            ],
            [
              "What happens if I leave?",
              "Your repository, scripts and customer-hosted artifacts remain yours. Your subscription governs access to paid Forge operations. Keep your repository and infrastructure available for continued access to your artifacts.",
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
const commands: Record<string, string> = {
  cli: "# Set up your project\n# From the folder containing both preview wheels\npython3 -m venv .venv\nsource .venv/bin/activate\npython -m pip install ./forge_product_model-*.whl ./forge_workbench_cli-*.whl\n\n# Move into your repository, then run\ncd /path/to/your/repository\nforge init\nforge doctor\nforge launch",
  agent:
    "# Set up your coding agent\n# First install the preview wheels using the CLI tab\n# In your repository, choose codex or claude\nforge init --agent codex\nforge doctor\nforge launch\n# Ask your agent to help build or hydrate the model",
};
function InstallCode({ mode }: { mode: string }) {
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
              Use macOS or Linux with Python 3.11 or newer, Bash and an internet
              connection for Python dependencies. For this private preview, ask
              the Forge maintainer for both the model and CLI wheel files and
              place them in the same folder.
            </p>
          </div>
          <Tabs value={method} onValueChange={setMethod}>
            <TabsList aria-label="Installation method">
              <TabsTrigger value="cli">CLI</TabsTrigger>
              <TabsTrigger value="agent">Coding Agent</TabsTrigger>
            </TabsList>
            <div className="installation-panels">
              {Object.keys(commands).map((mode) => (
                <TabsContent
                  key={mode}
                  value={mode}
                  forceMount
                  inert={method !== mode}
                  aria-hidden={method !== mode}
                >
                  <InstallCode mode={mode} />
                </TabsContent>
              ))}
            </div>
          </Tabs>
        </div>
      </section>
      <section className="wrap section setup-grid">
        <div>
          <Heading first="Use your repository." />
        </div>
        <div>
          <p>
            Replace the example repository path with your own and keep the
            virtual environment active. Forge creates a <code>.forge/</code>{" "}
            model without overwriting existing records. The dashboard opens
            locally in your browser.
          </p>
          <p>
            To run tests or deployment checks, add your own scripts under{" "}
            <code>.forge/scripts/</code> and configure their environments in{" "}
            <code>.forge/operations.yaml</code>. In Deployments, enable
            automatic checks for configured environments and choose a frequency.
            Checks run while the local dashboard server is running.
          </p>
          <p>
            Use <code>forge doctor</code> for local setup problems. Test
            mappings and deployment declarations are not execution results; the
            dashboard labels missing or stale evidence.
          </p>
        </div>
      </section>
      <section className="wrap section setup-grid">
        <div>
          <Heading first="Connect your account." />
        </div>
        <div>
          <p>
            An account and subscription are separate from setting up the local
            workbench. The current billing integration is still being developed.
          </p>
          <CTA to="/sign-up">Create an Account</CTA>
        </div>
      </section>
      <section className="wrap section">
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
function Pricing() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [pricingState, setPricingState] = useState<
    "loading" | "ready" | "error"
  >("loading");
  useEffect(() => {
    let active = true;
    loadPlans()
      .then((value) => {
        if (active) {
          setPlans(value);
          setPricingState("ready");
        }
      })
      .catch(() => {
        if (active) setPricingState("error");
      });
    return () => {
      active = false;
    };
  }, []);
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const selectedPlan = plans.find((p) => p.cycle === cycle);
  return (
    <>
      <h1 className="sr-only">Pricing</h1>
      <section className="wrap first-section pricing-layout pricing-start">
        <div className="price-panel">
          <Tabs
            value={cycle}
            onValueChange={(v) => setCycle(v as BillingCycle)}
          >
            <TabsList aria-label="Billing cycle">
              <TabsTrigger value="monthly">Monthly</TabsTrigger>
              <TabsTrigger value="annual">Annually</TabsTrigger>
            </TabsList>
          </Tabs>
          <div
            className={selectedPlan ? "price" : "price price-status"}
            aria-live="polite"
            aria-busy={pricingState === "loading"}
          >
            {selectedPlan
              ? formatPrice(selectedPlan)
              : pricingState === "loading"
                ? "Loading pricing…"
                : "Pricing unavailable"}
            {selectedPlan && (
              <span> / {cycle === "monthly" ? "month" : "year"}</span>
            )}
          </div>
          <p>
            {cycle === "monthly" ? "Billed monthly." : "Billed annually."}
            <br />
            Final taxes and total are shown at checkout.
          </p>
          <CTA to={`/sign-up?cycle=${cycle}`}>Get Started</CTA>
        </div>
        <div className="price-includes">
          <h3>Included with your account</h3>
          {[
            "Agent-maintained architecture and decisions",
            "CLI and agent workflow guidance",
            "Local project workbench",
            "Revision-linked verification evidence",
            "Project environments and delivery history",
          ].map((x) => (
            <p key={x}>
              <Check size={16} />
              {x}
            </p>
          ))}
        </div>
      </section>
      <section className="wrap section">
        <Heading first="What’s included" />
        <div className="two-columns">
          <div>
            <h3>The Forge subscription</h3>
            <p>
              A subscription to Forge for your account. Your code, models and
              execution stay on your own infrastructure.
            </p>
          </div>
          <div>
            <h3>Your operating costs</h3>
            <p>
              Your agent, CI and hosting are billed separately by your
              providers.
            </p>
          </div>
        </div>
      </section>
      <section className="wrap section">
        <FAQ
          items={[
            [
              "How do I subscribe?",
              "Create an account, choose monthly or annual billing, and complete checkout. Manage your subscription from your account.",
            ],
            [
              "What about an agency or several projects?",
              "Use Forge across your projects with one account subscription. The price does not depend on how many projects you work on.",
            ],
            [
              "What happens on cancellation?",
              "Cancellation stops renewal. Your code and customer-hosted artifacts remain yours; access to paid operations follows your subscription term.",
            ],
          ]}
        />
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
    document.title = `Forge: ${pathname === "/" ? "Architecture, code and test results" : pathname.slice(1).replaceAll("-", " ")}`;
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
    <IdentityProvider>
      <ScrollAndTitle />
      <a className="skip-link" href="#main">
        Skip to Content
      </a>
      <Header />
      <main id="main" className="page-content">
        <Outlet />
      </main>
      <Footer />
    </IdentityProvider>
  );
}

export const pageRoutes = (
  <>
    <Route path="/" element={<Home />} />
    <Route path="/product" element={<Product />} />
    <Route path="/model" element={<Model />} />
    <Route path="/ownership" element={<Ownership />} />
    <Route path="/get-started" element={<GetStarted />} />
    <Route path="/pricing" element={<Pricing />} />
    <Route path="/sign-up" element={<AuthPage key="signup" />} />
    <Route path="/auth/callback" element={<AuthCallback />} />
    <Route path="/sign-in" element={<AuthPage key="signin" signIn />} />
    <Route path="/account" element={<AccountPage />} />
    <Route path="/workspaces" element={<AccountPage />} />
    <Route path="/cli/authorize" element={<CliAuthorizePage />} />
    {Object.keys(info).map((kind) => (
      <Route key={kind} path={`/${kind}`} element={<Info kind={kind} />} />
    ))}
    <Route path="/support" element={<Support />} />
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
// description: Route public product, pricing, installation and account pages; the support form remains
//   a local prototype.
// container: container:commercial_browser
// responsibilities:
// - Route public product, pricing, installation and account pages; the support form remains a local
//   prototype.
// @forge:end

// @forge:code
// id: route_commercial_site
// name: Route Commercial Site
// description: Render public product, pricing and installation routes plus account navigation; support
//   submissions use a local mock.
// component: component:commercial_site
// @forge:end
