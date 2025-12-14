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
      className={`bg-background border border-border rounded-xl shadow-[0px_3px_0px_0px_rgba(200,200,200)] shadow-border transition-all hover:translate-y-[-2px] ${className}`}
    >
      <div className="p-3 border-b border-border flex justify-between items-center bg-muted/30 rounded-t-xl">
        <span className="text-sm font-mono text-muted-foreground">{code}</span>
        <span className="text-sm font-medium text-foreground">
          {name}{" "}
          {isFree && <span className="text-muted-foreground ml-1">(FREE)</span>}
        </span>
      </div>
      <div className="p-6 flex items-center justify-center min-h-[180px] w-full">
        {children}
      </div>
    </div>
  );
}
