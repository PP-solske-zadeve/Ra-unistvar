import React from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  backLink?: React.ReactNode;
}

export function PageHeader({ title, subtitle, actions, backLink }: PageHeaderProps) {
  return (
    <header className="bg-surface-container-lowest border-b border-outline-variant px-lg md:px-2xl py-lg flex flex-col sm:flex-row sm:items-center justify-between gap-md">
      <div className="flex flex-col gap-xs min-w-0">
        {backLink && <div className="mb-xs">{backLink}</div>}
        <h1 className="text-headline-md md:text-headline-lg text-on-surface truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-body-sm text-on-surface-variant">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-sm shrink-0">
          {actions}
        </div>
      )}
    </header>
  );
}
