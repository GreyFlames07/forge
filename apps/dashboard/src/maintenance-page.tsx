import { MaintenancePanel } from "./maintenance-panel";

// @forge:code
// id: render_maintenance_page
// name: Render maintenance page
// description: Present maintenance as a dedicated Deployments sidebar subpage,
//   independently of infrastructure graph selection and model loading.
// component: component:dashboard_deployments_view
// symbol: MaintenancePage
// @forge:end
export function MaintenancePage() {
  return <section className="context-view min-w-0" aria-label="Deployment maintenance">
    <MaintenancePanel />
  </section>;
}
