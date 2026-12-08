"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from "lucide-react";

type ToastType = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => {
        dismiss(id);
      }, 4500);
    },
    [dismiss],
  );

  const styleFor = (type: ToastType) => {
    switch (type) {
      case "success":
        return "border-success bg-success-container text-on-success-container";
      case "error":
        return "border-error bg-error-container text-on-error-container";
      case "warning":
        return "border-warning bg-warning-container text-on-warning-container";
      case "info":
        return "border-outline-variant bg-surface-container-lowest text-on-surface";
    }
  };

  const iconFor = (type: ToastType) => {
    switch (type) {
      case "success":
        return <CheckCircle2 className="h-5 w-5 text-success shrink-0" />;
      case "error":
        return <XCircle className="h-5 w-5 text-error shrink-0" />;
      case "warning":
        return <AlertTriangle className="h-5 w-5 text-warning shrink-0" />;
      case "info":
        return <Info className="h-5 w-5 text-on-primary-container shrink-0" />;
    }
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 md:bottom-5 right-4 z-50 flex flex-col gap-sm max-w-[24rem] w-[calc(100vw-2rem)]"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`flex items-start gap-md rounded-[4px] border p-lg shadow-sm ${styleFor(toast.type)}`}
          >
            {iconFor(toast.type)}
            <div className="flex-1 min-w-0">
              <p className="text-title-md leading-tight">{toast.title}</p>
              {toast.description && (
                <p className="mt-xs text-body-sm opacity-90">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Zapri obvestilo"
              className="rounded-[4px] p-xs hover:bg-surface-container-lowest/60 transition-colors duration-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast mora biti uporabljen znotraj ToastProvider.");
  }
  return ctx;
}
