import type { DeploymentTarget } from './deployment-model';
/** An aggregate is healthy only when every target has a healthy recorded check. */
export function containerHealth(targets: DeploymentTarget[]): 'healthy' | 'unhealthy' | 'unknown' {
  if (targets.some(target => target.check?.health === 'unhealthy')) return 'unhealthy';
  if (targets.length && targets.every(target => target.check?.health === 'healthy')) return 'healthy';
  return 'unknown';
}

// @forge:code
// id: overview_health_aggregation
// name: overview health aggregation
// description: Aggregate recorded service checks without claiming unknown services are healthy.
// component: component:dashboard_overview
// @forge:end
