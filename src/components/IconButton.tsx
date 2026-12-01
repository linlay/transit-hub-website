import { forwardRef, type ButtonHTMLAttributes } from "react";

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "title"> & {
  label: string;
  showTooltip?: boolean;
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, showTooltip = true, className = "icon-button", type = "button", children, ...props },
  ref,
) {
  return (
    <button {...props} ref={ref} type={type} className={`${className} action-icon`} aria-label={label} data-tooltip={showTooltip ? label : undefined}>
      {children}
    </button>
  );
});
