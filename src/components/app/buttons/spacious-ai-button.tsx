"use client";

import React, { ReactNode } from "react";
import styles from "./spacious-ai-button.module.css";

interface SpaciousAiButtonProps {
  onClick?: () => void;
  className?: string;
  name?: string;
  icon?: ReactNode;
  text?: string;
  children?: ReactNode;
  disabled?: boolean;
  style?: React.CSSProperties;
}

export function SpaciousAiButton({
  onClick,
  className = "",
  name,
  icon,
  text,
  children,
  disabled = false,
  style,
}: SpaciousAiButtonProps) {
  // Priority: children > text with name > text > icon only > default
  const content = children
    ? children
    : text
    ? name
      ? `${text}, ${name}?`
      : text
    : name
    ? `What's on your mind, ${name}?`
    : icon
    ? icon
    : "What's on your mind?";

  return (
    <div className={styles.wrapper}>
      <div
        onClick={disabled ? undefined : onClick}
        className={`${styles.button} ${
          styles.flexContainer
        } ${className} instrument-serif-regular text-xl ${
          disabled ? "opacity-50 cursor-not-allowed" : ""
        }`}
        role="button"
        tabIndex={disabled ? -1 : 0}
        style={style}
        aria-disabled={disabled}
      >
        {icon && (
          <span className="flex items-center justify-center">{icon}</span>
        )}
        {(text || name || children) && !icon && content}
        {icon && (text || name) && (
          <span>{typeof content === "string" ? content : text}</span>
        )}
      </div>
    </div>
  );
}
