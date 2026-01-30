import { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import styles from "./elegant-button.module.css";

interface ElegantButtonProps extends ComponentProps<"button"> {
  className?: string;
  icon?: ReactNode;
  /** Whether the button is in an active/toggled state */
  isActive?: boolean;
}

export function ElegantButton({
  className,
  children,
  icon,
  isActive = false,
  ...props
}: ElegantButtonProps) {
  return (
    <button
      className={cn(
        styles.elegantButton,
        isActive && styles.elegantButtonActive,
        className,
      )}
      aria-pressed={isActive}
      {...props}
    >
      {icon && <span className="flex items-center justify-center">{icon}</span>}
      {children}
    </button>
  );
}
