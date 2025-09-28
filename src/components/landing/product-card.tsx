import { ReactNode } from "react";

interface ProductCardProps {
  code: string;
  name: string;
  children: ReactNode;
  isFree?: boolean;
  className?: string;
}

export default function ProductCard({
  code,
  name,
  children,
  isFree = false,
  className = "",
}: ProductCardProps) {
  return (
    <div
      className={`bg-background rounded-xl border border-border ${className}`}
    >
      <div className="p-3 border-b border-border flex justify-between items-center">
        <span className="text-sm text-muted-foreground font-mono">{code}</span>
        <span className="text-sm text-muted-foreground">
          {name} {isFree && "(FREE)"}
        </span>
      </div>
      <div className="p-6 flex items-center justify-center min-h-[180px] w-full">
        {children}
      </div>
    </div>
  );
}
