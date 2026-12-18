import type { ReactNode } from "react";
import "./editor-header.css";

/** Shared name-and-actions row for every editor. Embedded headers inherit a sticky parent. */
export function EditorHeader({ name, actions, label, sticky = true, className = "", actionsClassName = "" }: {
  name: ReactNode; actions: ReactNode; label: string; sticky?: boolean; className?: string; actionsClassName?: string;
}) {
  return <header className={`editor-header ${sticky ? "editor-header--sticky" : "editor-header--embedded"} ${className}`}>
    <div className="editor-header__name">{name}</div>
    <div className={`editor-header__actions ${actionsClassName}`} role="group" aria-label={label}>{actions}</div>
  </header>;
}
