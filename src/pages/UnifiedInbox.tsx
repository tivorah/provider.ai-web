import { isMockMode } from "../api";
import { InboxPage as DemoInbox } from "../features/inbox/UnifiedInbox";
import { LiveInbox } from "../features/inbox/live/LiveInbox";

/** The demo workspace keeps its sample shared inbox; a real workspace shows the person's own connected mailboxes. */
export function InboxPage() {
  return isMockMode ? <DemoInbox /> : <LiveInbox />;
}
