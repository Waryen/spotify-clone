import { Plus } from "lucide-react";
import { useRef, useState } from "react";

import { useCreatePlaylist } from "@/containers/playlists";
import { Button, Dialog, Field, Form, Input, Textarea } from "@/ui";

const CreatePlaylistForm = ({ onClose }: { onClose: () => void }) => {
  const createPlaylist = useCreatePlaylist();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  const validName = name.trim();

  const submit = () => {
    setIsSubmitted(true);
    if (!validName) {
      nameRef.current?.focus();
      return;
    }
    createPlaylist({ name: validName, description: description.trim() });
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
          <Button type="submit">Create</Button>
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
      <Field label="Description (optional)">
        <Textarea
          placeholder="Add a description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>
    </Form>
  );
};

/** The button that creates a playlist, and its dialog. */
export const CreatePlaylist = () => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setIsOpen(true)}>
        <Plus aria-hidden="true" />
        Create
      </Button>
      {/* The form only exists while the dialog is open, so it is always empty at first. */}
      <Dialog open={isOpen} onOpenChange={setIsOpen} title="Create playlist">
        <CreatePlaylistForm onClose={() => setIsOpen(false)} />
      </Dialog>
    </>
  );
};
