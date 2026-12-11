import { STATUS_LABEL, STATUS_TONE, type StatusDokumen } from "@/lib/label";

/** While signatures are in progress, the active step's label says more than "Proses TTD". */
export function StatusBadge({ status, langkah }: { status: StatusDokumen; langkah?: string | null }) {
  const label = status === "proses_ttd" && langkah ? langkah : STATUS_LABEL[status];
  return <span className={`badge ${STATUS_TONE[status]}`}>{label}</span>;
}
