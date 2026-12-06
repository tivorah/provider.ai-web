import { isMockMode } from "../api";
import { AnalyticsPage as DemoAnalytics } from "../features/analytics/AnalyticsPage";
import { LiveAnalytics } from "../features/analytics/live/LiveAnalytics";

/** The demo workspace keeps its sample figures; a real workspace shows its own. */
export function AnalyticsPage() {
  return isMockMode ? <DemoAnalytics /> : <LiveAnalytics />;
}
