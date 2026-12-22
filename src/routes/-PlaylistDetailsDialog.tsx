import type { LucideIcon } from "lucide-react";
import { useRef, useState } from "react";

import type { PlaylistDetails } from "@/types/models";
import { Button, Dialog, Field, Form, Input, Textarea } from "@/ui";

type DetailsFormProps = {
  /** What the fields hold at first. */
  initial: PlaylistDetails;
  /** The label of the button that submits. */
  submitLabel: string;
  /**
   * Called with a name that is not blank, unless nothing differs from `initial`. The description
   * may be blank only if `initial` has none: Spotify cannot remove a description.
   */
  onSubmit: (details: PlaylistDetails) => void;
  onClose: () => void;
};

const DetailsForm = ({ initial, submitLabel, onSubmit, onClose }: DetailsFormProps) => {
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [details, setDetails] = useState(initial);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const name = details.name.trim();
  const description = details.description.trim();
  // Spotify answers that it removed a description, but keeps it.
  const isDescriptionRequired = initial.description.trim() !== "";
  const isDescriptionMissing = isDescriptionRequired && !description;

  const submit = () => {
    setIsSubmitted(true);
    if (!name) return nameRef.current?.focus();
    if (isDescriptionMissing) return descriptionRef.current?.focus();
    const isUnchanged = name === initial.name && description === initial.description;
    if (!isUnchanged) onSubmit({ name, description });
    onClose();
  };

  return (
    <Form
      onSubmit={submit}
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">{submitLabel}</Button>
        </>
      }
    >
      <Field
        label="Name (required)"
        error={isSubmitted && !name && "Enter a name for the playlist."}
      >
        <Input
          ref={nameRef}
          required
          autoComplete="off"
          placeholder="Playlist name"
          value={details.name}
          onChange={({ target }) => setDetails({ ...details, name: target.value })}
        />
      </Field>
      <Field
        label={isDescriptionRequired ? "Description (required)" : "Description (optional)"}
        error={
          isSubmitted &&
          isDescriptionMissing &&
          "Spotify cannot remove a description. Write a new one instead."
        }
      >
        <Textarea
          ref={descriptionRef}
          required={isDescriptionRequired}
          placeholder="Add a description"
          value={details.description}
          onChange={({ target }) => setDetails({ ...details, description: target.value })}
        />
      </Field>
    </Form>
  );
};

type PlaylistDetailsDialogProps = Omit<DetailsFormProps, "initial" | "onClose"> & {
  /** Of the button that opens the dialog. */
  icon: LucideIcon;
  label: string;
  title: string;
  initial?: PlaylistDetails;
};

/** A button, and the dialog it opens to create a playlist or to edit its details. */
export const PlaylistDetailsDialog = ({
  icon: Icon,
  label,
  title,
  initial = { name: "", description: "" },
  ...form
}: PlaylistDetailsDialogProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={setIsOpen}
      title={title}
      trigger={
        <Button variant="secondary" size="sm">
          <Icon aria-hidden="true" />
          {label}
        </Button>
      }
    >
      <DetailsForm {...form} initial={initial} onClose={() => setIsOpen(false)} />
    </Dialog>
  );
};
