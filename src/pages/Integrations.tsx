import { isMockMode } from "../api";
import { IntegrationsPage as DemoIntegrations } from "../features/integrations/IntegrationsPage";
import { LiveIntegrations } from "../features/integrations/live/LiveIntegrations";

/** The demo workspace keeps its pretend connections; a real workspace gets real ones. */
export function IntegrationsPage() {
  return isMockMode ? <DemoIntegrations /> : <LiveIntegrations />;
}
