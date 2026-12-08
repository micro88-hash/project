import type { ButtonHTMLAttributes } from "react";

export default function Button({ className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={`rounded-xl bg-brand-600 px-4 py-2 font-semibold text-white ${className}`} {...props} />;
}
