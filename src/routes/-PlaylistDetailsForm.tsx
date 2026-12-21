import { useRef, useState } from "react";

import type { PlaylistDetails } from "@/containers/playlists";
import { Button, Field, Form, Input, Textarea } from "@/ui";

export type PlaylistDetailsFormProps = {
  /** What the fields hold at first. */
  initial?: PlaylistDetails;
  /** The label of the button that submits. */
  submitLabel: string;
  /**
   * Called with a name that is not blank, unless nothing differs from `initial`. The description
   * may be blank only if `initial` has none: Spotify cannot remove a description.
   */
  onSubmit: (details: PlaylistDetails) => void;
  onClose: () => void;
};

/** The name and the description of a playlist, to create it or to edit it. */
export const PlaylistDetailsForm = ({
  initial = { name: "", description: "" },
  submitLabel,
  onSubmit,
  onClose
}: PlaylistDetailsFormProps) => {
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const validName = name.trim();
  const validDescription = description.trim();
  // Spotify answers that it removed a description, but keeps it.
  const isDescriptionRequired = initial.description.trim() !== "";
  const isDescriptionMissing = isDescriptionRequired && !validDescription;

  const submit = () => {
    setIsSubmitted(true);
    if (!validName) {
      nameRef.current?.focus();
      return;
    }
    if (isDescriptionMissing) {
      descriptionRef.current?.focus();
      return;
    }
    const details = { name: validName, description: validDescription };
    // Nothing to tell Spotify.
    const isUnchanged =
      details.name === initial.name && details.description === initial.description;
    if (!isUnchanged) onSubmit(details);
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
        error={isSubmitted && !validName ? "Enter a name for the playlist." : undefined}
      >
        <Input
          ref={nameRef}
          required
          autoComplete="off"
          placeholder="Playlist name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field
        label={isDescriptionRequired ? "Description (required)" : "Description (optional)"}
        error={
          isSubmitted && isDescriptionMissing
            ? "Spotify cannot remove a description. Write a new one instead."
            : undefined
        }
      >
        <Textarea
          ref={descriptionRef}
          required={isDescriptionRequired}
          placeholder="Add a description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>
    </Form>
  );
};
