import { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import styles from "./elegant-button.module.css";

interface ElegantButtonProps extends ComponentProps<"button"> {
  className?: string;
  icon?: ReactNode;
}

export function ElegantButton({
  className,
  children,
  icon,
  ...props
}: ElegantButtonProps) {
  return (
    <button className={cn(styles.elegantButton, className)} {...props}>
      {icon && <span className="flex items-center justify-center">{icon}</span>}
      {children}
    </button>
  );
}
