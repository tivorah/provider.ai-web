import { CountUp } from "../../../components/CountUp";
import { PageHeader } from "../../../components/PageHeader";
import { AlertTriangle, ArrowUpRight, ChevronRight, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { avatarToneClass } from "../../../utils/tailwind";

export function ModuleHeader({ eyebrow, title, subtitle, action, onAction }: { eyebrow: string; title: string; subtitle: string; action?: string; onAction?: () => void }) {
  return <PageHeader category={eyebrow} title={title} description={subtitle}>
    {action && onAction && <button className="primary-button" onClick={onAction}><Plus size={17} />{action}</button>}
  </PageHeader>;
}

export function Avatar({ initials, tone, large = false }: { initials: string; tone: string; large?: boolean }) {
  return <span className={`domain-avatar [flex:none] [width:37px] [height:37px] [border-radius:11px] [display:grid] [place-items:center] [font-size:11px] [font-weight:800] [&.large]:[width:58px] [&.large]:[height:58px] [&.large]:[border-radius:16px] [&.large]:[font-size:15px] ${avatarToneClass(tone)} ${large ? "large" : ""}`}>{initials}</span>;
}

export function SummaryStat({ icon, value, label, detail }: { icon: ReactNode; value: string; label: string; detail: string; tone?: string }) {
  return <div className="summary-card"><div className="flex items-center justify-between gap-3 text-muted"><p className="text-[13px] font-medium text-muted">{label}</p><span className="text-[#a3a69d] [&_svg]:size-4">{icon}</span></div><strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink tabular-nums"><CountUp value={value} /></strong><p className="text-xs leading-5 text-muted">{detail}</p></div>;
}

export function FinanceKpi({ icon, label, value, trend, detail, positive = false }: { icon: ReactNode; label: string; value: string; trend?: string; detail?: string; positive?: boolean }) {
  return <article className="summary-card"><div className="flex items-center justify-between gap-3 text-muted"><p className="text-[13px] font-medium text-muted">{label}</p><span className="text-[#a3a69d] [&_svg]:size-4">{icon}</span></div><strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink tabular-nums"><CountUp value={value} /></strong><p className={`text-xs leading-5 ${positive ? 'text-positive' : 'text-muted'}`}>{trend && <span>{trend} · </span>}{detail ?? 'Compared with the previous period'}</p></article>;
}

export function ActionRow({ tone, title, meta, onAction }: { tone: string; title: string; meta: string; onAction?: () => void }) {
  const content = <><span className={tone}><AlertTriangle size={15} /></span><span><strong>{title}</strong><small>{meta}</small></span>{onAction && <ChevronRight size={15} />}</>;
  const className = "action-row w-full border-0 border-t border-[#e2e7e4] bg-white py-3 text-left grid grid-cols-[29px_1fr_15px] items-center gap-2 [&>span:first-child]:grid [&>span:first-child]:size-[29px] [&>span:first-child]:place-items-center [&>span:first-child]:rounded-lg [&>span.rose]:bg-danger/10 [&>span.rose]:text-danger [&>span.amber]:bg-warning/10 [&>span.amber]:text-warning [&>span.violet]:bg-[#f4f6f5] [&>span.violet]:text-ink [&_strong]:block [&_strong]:text-[13px] [&_small]:mt-1 [&_small]:block [&_small]:text-[12px] [&_small]:text-muted";
  return onAction ? <button className={className} onClick={onAction}>{content}</button> : <div className={className}>{content}</div>;
}
