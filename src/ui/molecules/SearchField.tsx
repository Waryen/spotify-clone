import { Search } from "lucide-react";
import { useLayoutEffect, useRef } from "react";

import { Input } from "../atoms/Input";

type SearchFieldProps = {
  /** Read by screen readers, and shown while the field is empty. */
  label: string;
  /** The current search. It replaces the text when it changes, e.g. with the back button. */
  value: string;
  onSearch: (value: string) => void;
};

/** Searches when the user presses Enter. */
export const SearchField = ({ label, value, onSearch }: SearchFieldProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    inputRef.current!.value = value;
  }, [value]);

  return (
    <form
      role="search"
      className="relative w-full"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(inputRef.current!.value);
      }}
    >
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 left-3 size-5 text-muted-foreground"
      />
      <Input
        ref={inputRef}
        type="search"
        enterKeyHint="search"
        aria-label={label}
        placeholder={label}
        className="rounded-full pl-10"
      />
    </form>
  );
};
