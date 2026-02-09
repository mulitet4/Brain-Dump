"use client";

import React, { ReactNode } from "react";
import styles from "./spacious-ai-button.module.css";

interface SpaciousAiButtonProps {
  onClick?: () => void;
  className?: string;
  icon?: ReactNode;
  text?: string;
  children?: ReactNode;
  disabled?: boolean;
  style?: React.CSSProperties;
}

export function SpaciousAiButton({
  onClick,
  className = "",
  icon,
  text,
  children,
  disabled = false,
  style,
}: SpaciousAiButtonProps) {
  // Priority: children > text > icon only > default
  const content = children
    ? children
    : text
      ? text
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
        {(text || children) && !icon && content}
        {icon && text && (
          <span>{typeof content === "string" ? content : text}</span>
        )}
      </div>
    </div>
  );
}
