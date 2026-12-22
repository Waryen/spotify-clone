import { Slot } from "radix-ui";
import { type ReactElement, useId } from "react";

type FieldProps = {
  label: string;
  /** Why the value is not accepted. */
  error?: string | false;
  /** The `Input` or `Textarea`, which gets its label and its error from here. */
  children: ReactElement;
};

/** A form control with its label above and its error below. */
export const Field = ({ label, error, children }: FieldProps) => {
  const id = useId();
  const errorId = useId();

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <Slot.Root
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      >
        {children}
      </Slot.Root>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
};
