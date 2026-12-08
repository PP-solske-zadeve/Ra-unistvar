import React from "react";
import { AlertCircle, CheckCircle2, AlertTriangle } from "lucide-react";

export function EmptyState({
  icon,
  title,
  description,
  actions,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <section className="bg-surface-container-lowest border border-outline-variant rounded-[4px] p-xl md:p-2xl flex flex-col items-center justify-center text-center gap-md">
      <div className="w-12 h-12 rounded-[4px] bg-surface-container flex items-center justify-center text-on-surface-variant">
        {icon}
      </div>
      <h2 className="text-headline-md text-on-surface">{title}</h2>
      <p className="text-body-md text-on-surface-variant max-w-prose">
        {description}
      </p>
      {actions && (
        <div className="flex flex-wrap items-center justify-center gap-sm mt-xs">
          {actions}
        </div>
      )}
    </section>
  );
}

export function InlineAlert({
  variant,
  title,
  children,
  action,
}: {
  variant: "error" | "warning" | "success" | "info";
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  const styles = {
    error: "bg-error-container text-on-error-container border-error",
    warning: "bg-warning-container text-on-warning-container border-warning",
    success: "bg-success-container text-on-success-container border-success",
    info: "bg-surface-container-low text-on-surface border-outline-variant",
  }[variant];

  const Icon =
    variant === "error"
      ? AlertCircle
      : variant === "warning"
        ? AlertTriangle
        : CheckCircle2;

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={`rounded-[4px] border p-lg flex flex-col sm:flex-row sm:items-center justify-between gap-md ${styles}`}
    >
      <div className="flex items-start gap-md">
        <Icon className="h-5 w-5 shrink-0 mt-0.5" />
        <div className="flex flex-col gap-xs">
          {title && <p className="text-title-md">{title}</p>}
          <div className="text-body-sm">{children}</div>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
