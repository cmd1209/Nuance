import { forwardRef, type SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";

/** Native selection behavior with shared Nuance control dimensions and arrow spacing. */
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ children, ...props }, ref) {
  return <span className="interface-select">
    <select ref={ref} {...props}>{children}</select>
    <ChevronDown size={16} aria-hidden="true" />
  </span>;
});
