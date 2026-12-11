import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-medium border",
  {
    variants: {
      variant: {
        default: "bg-white/[0.06] text-text-secondary border-border",
        success: "bg-status-success/10 text-status-success border-status-success/20",
        warning: "bg-status-warning/10 text-status-warning border-status-warning/20",
        error: "bg-status-error/10 text-status-error border-status-error/20",
        info: "bg-status-info/10 text-status-info border-status-info/20",
        claude: "bg-provider-claude/10 text-provider-claude border-provider-claude/20",
        openai: "bg-provider-openai/10 text-provider-openai border-provider-openai/20",
        google: "bg-provider-google/10 text-provider-google border-provider-google/20",
        local: "bg-provider-local/10 text-provider-local border-provider-local/20",
        outline: "bg-transparent text-text-tertiary border-border",
      },
    },
    defaultVariants: { variant: "default" },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
