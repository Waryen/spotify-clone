import { Plus } from "lucide-react";
import { useState } from "react";

import { useCreatePlaylist } from "@/containers/playlists";
import { Button, Dialog } from "@/ui";

import { PlaylistDetailsForm } from "./-PlaylistDetailsForm";

/** The button that creates a playlist, and its dialog. */
export const CreatePlaylist = () => {
  const createPlaylist = useCreatePlaylist();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setIsOpen(true)}>
        <Plus aria-hidden="true" />
        Create
      </Button>
      {/* The form only exists while the dialog is open, so it is always empty at first. */}
      <Dialog open={isOpen} onOpenChange={setIsOpen} title="Create playlist">
        <PlaylistDetailsForm
          submitLabel="Create"
          onSubmit={createPlaylist}
          onClose={() => setIsOpen(false)}
        />
      </Dialog>
    </>
  );
};
