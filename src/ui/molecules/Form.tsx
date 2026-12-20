import { ReactNode, SubmitEvent } from "react";

export type FormProps = {
  /** The `Field`s. */
  children: ReactNode;
  /** The buttons, the one that submits last. */
  actions: ReactNode;
  onSubmit: () => void;
};

/** Leaves the validation to its parent, which shows the errors in the `Field`s. */
export const Form = ({ children, actions, onSubmit }: FormProps) => {
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={submit}>
      {children}
      <div className="flex flex-wrap justify-end gap-2">{actions}</div>
    </form>
  );
};
