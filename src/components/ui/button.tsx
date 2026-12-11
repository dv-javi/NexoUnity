import { forwardRef } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-sm font-medium transition-all duration-100 disabled:pointer-events-none disabled:opacity-40 select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/30",
  {
    variants: {
      variant: {
        default:
          "bg-white text-black hover:bg-white/90 active:bg-white/80 rounded-md shadow-elevated",
        secondary:
          "bg-background-elevated text-text-primary border border-border hover:bg-background-overlay hover:border-border-strong active:bg-background-elevated rounded-md",
        ghost:
          "text-text-secondary hover:text-text-primary hover:bg-white/[0.06] active:bg-white/[0.04] rounded-md",
        destructive:
          "bg-status-error/10 text-status-error border border-status-error/20 hover:bg-status-error/15 rounded-md",
        link:
          "text-text-secondary hover:text-text-primary underline-offset-4 hover:underline p-0 h-auto",
      },
      size: {
        sm: "h-7 px-2.5 text-xs rounded",
        default: "h-8 px-3.5",
        lg: "h-9 px-4 text-md",
        icon: "h-7 w-7 p-0 rounded",
        "icon-sm": "h-6 w-6 p-0 rounded",
        "icon-lg": "h-9 w-9 p-0 rounded-md",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
