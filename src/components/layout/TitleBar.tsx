import { cn } from "@/lib/utils";

interface TitleBarProps {
  title?: string;
  className?: string;
  children?: React.ReactNode;
}

export function TitleBar({ title, className, children }: TitleBarProps) {
  return (
    <div
      className={cn(
        "titlebar-drag h-11 flex items-center px-4 border-b border-border flex-shrink-0",
        className
      )}
    >
      {title && (
        <h1 className="titlebar-no-drag text-sm font-medium text-text-primary">{title}</h1>
      )}
      {children && <div className="titlebar-no-drag flex-1">{children}</div>}
    </div>
  );
}
