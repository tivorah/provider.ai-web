import { useEffect, useState } from "react";
import { Link2, RefreshCw, X } from "lucide-react";
import { api } from "../../api";
import type { XeroConnection } from "../../types";

/** Live Xero connection state, backed by the integrations API. */
export function useXeroConnection() {
  const [xero, setXero] = useState<XeroConnection>({ status: "disconnected", settings: {} });
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const message = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

  useEffect(() => {
    api.xeroStatus()
      .then(setXero)
      .catch((cause) => setError(message(cause, "Xero status is unavailable")))
      .finally(() => setLoading(false));
  }, []);

  const connect = async () => {
    setError("");
    try {
      const result = await api.xeroAuthorize();
      window.location.assign(result.authorizeUrl);
    } catch (cause) {
      setError(message(cause, "Xero connection could not start"));
    }
  };
  const disconnect = async () => {
    setError("");
    try {
      await api.xeroDisconnect();
      setXero({ status: "disconnected", settings: {} });
    } catch (cause) {
      setError(message(cause, "Xero could not be disconnected"));
    }
  };
  const sync = async () => {
    setSyncing(true);
    setError("");
    try {
      setXero(await api.xeroSync());
    } catch (cause) {
      setError(message(cause, "Xero sync could not be queued"));
    } finally {
      setSyncing(false);
    }
  };

  return { xero, connected: xero.status === "connected", loading, syncing, error: error || xero.lastError, connect, disconnect, sync };
}

export function XeroConnectionPanel({ connection }: { connection: ReturnType<typeof useXeroConnection> }) {
  const { xero, connected, syncing, error, connect, disconnect, sync } = connection;
  const lastSync = xero.lastSyncAt ? new Date(xero.lastSyncAt).toLocaleString("en-AU") : "Not synced";
  return (
    <div className="grid gap-4">
      {error && <div role="alert" className="rounded-lg border border-danger/20 bg-danger/5 p-3 text-[12px] text-danger">{error}</div>}
      <div className="rounded-lg border border-line bg-[#fbfcfb] p-4">
        <strong className="text-[13px] text-ink">What happens after connection</strong>
        <ol className="mb-0 mt-3 grid gap-2 pl-5 text-[12.5px] leading-5 text-copy">
          <li>Approved payer records become Xero contacts.</li>
          <li>Approved invoices and credit notes are sent once with duplicate protection.</li>
          <li>Xero payments return to VivaWorkbench for reconciliation.</li>
          <li>Rejected or unmatched records stay visible in Accounting for resolution.</li>
        </ol>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Fact label="VivaWorkbench owns" value="Shifts, visits, notes and claim evidence" />
        <Fact label="Xero organisation" value={xero.organisationName ?? (connected ? "Connected organisation" : "Not connected")} />
        <Fact label="Last sync" value={lastSync} />
      </div>
      {connected && (
        <div className="grid gap-2">
          <Toggle label="Sync approved invoices automatically" />
          <Toggle label="Create Xero contacts from approved payer records" />
          <Toggle label="Import payments for reconciliation" />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {connected ? (
          <>
            <button className="primary-button" onClick={sync} disabled={syncing}>
              <RefreshCw className={`size-4 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Queuing sync" : "Sync now"}
            </button>
            <button className="secondary-button text-danger" onClick={disconnect}>
              <X className="size-4" />Disconnect
            </button>
          </>
        ) : (
          <button className="primary-button" onClick={connect}>
            <Link2 className="size-4" />Connect Xero organisation
          </button>
        )}
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-[#fbfcfb] p-3">
      <small className="text-[11px] text-muted">{label}</small>
      <strong className="mt-1 block text-[12.5px] font-medium leading-5 text-ink">{value}</strong>
    </div>
  );
}

function Toggle({ label }: { label: string }) {
  return (
    <label className="flex min-h-11 items-center gap-3 rounded-lg border border-line px-4 text-[13px] font-medium">
      <input type="checkbox" defaultChecked className="size-4" />
      {label}
    </label>
  );
}
