import { forwardRef, type InputHTMLAttributes } from "react";

/** Native numeric input with the same dimensions as Select and optional units. */
export const NumberInput = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { unit?: string }>(
  function NumberInput({ unit, className = "", ...props }, ref) {
    return <span className={`interface-number ${className}`}>
      <input {...props} ref={ref} type="number" />
      {unit && <span aria-hidden="true">{unit}</span>}
    </span>;
  },
);
