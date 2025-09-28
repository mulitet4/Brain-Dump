import { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import styles from "./elegant-button.module.css";

interface ElegantButtonProps extends ComponentProps<"button"> {
  className?: string;
}

export function ElegantButton({
  className,
  children,
  ...props
}: ElegantButtonProps) {
  return (
    <button className={cn(styles.elegantButton, className)} {...props}>
      {children}
    </button>
  );
}
