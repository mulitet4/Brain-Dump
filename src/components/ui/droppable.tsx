import { cn } from '@/lib/utils';
import { useDroppable } from '@dnd-kit/core';

interface DroppableProps {
  id: string;
  className?: string;
  children?: React.ReactNode;
  style?: React.CSSProperties;
}

export function Droppable({ id, className, children, style, ...props }: DroppableProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: id
  });
  console.log('Droppable rendered with id:', id, 'isOver:', isOver);
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-lg transition-all duration-200",
        {
          "border-primary bg-primary/20 scale-110 shadow-lg ring-2 ring-primary/20": isOver,
          "border-transparent": !isOver
        },
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
