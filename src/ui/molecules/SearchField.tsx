import { Search } from "lucide-react";
import { SubmitEvent, useState } from "react";

import { Input } from "../atoms/Input";

export type SearchFieldProps = {
  /** Read by screen readers, and shown while the field is empty. */
  label: string;
  /** The current search. */
  value: string;
  onSearch: (value: string) => void;
};

/** Searches when the user presses Enter. */
export const SearchField = ({ label, value, onSearch }: SearchFieldProps) => {
  const [text, setText] = useState(value);

  // The current search replaces the text when it changes, e.g. with the browser's back button.
  const [previousValue, setPreviousValue] = useState(value);
  if (value !== previousValue) {
    setPreviousValue(value);
    setText(value);
  }

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onSearch(text);
  };

  return (
    <form role="search" className="relative w-full" onSubmit={submit}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 left-3 size-5 text-muted-foreground"
      />
      <Input
        type="search"
        enterKeyHint="search"
        aria-label={label}
        placeholder={label}
        className="rounded-full pl-10"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </form>
  );
};
