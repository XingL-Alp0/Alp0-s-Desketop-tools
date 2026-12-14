import type { ButtonHTMLAttributes } from "react";

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
  label: string;
  tone?: "default" | "danger";
}

export function IconButton({
  label,
  tone = "default",
  className = "",
  type = "button",
  title,
  children,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={`icon-button${tone === "danger" ? " icon-button--danger" : ""}${className ? ` ${className}` : ""}`}
      aria-label={label}
      title={title ?? label}
      {...rest}
    >
      {children}
    </button>
  );
}
