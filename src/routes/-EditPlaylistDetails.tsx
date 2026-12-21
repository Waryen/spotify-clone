import { Pencil } from "lucide-react";
import { useState } from "react";

import type { PlaylistDetails } from "@/containers/playlists";
import { Button, Dialog } from "@/ui";

import { PlaylistDetailsForm } from "./-PlaylistDetailsForm";

export type EditPlaylistDetailsProps = {
  details: PlaylistDetails;
  onEdit: (details: PlaylistDetails) => void;
};

/** The button that renames a playlist and changes its description, and its dialog. */
export const EditPlaylistDetails = ({ details, onEdit }: EditPlaylistDetailsProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setIsOpen(true)}>
        <Pencil aria-hidden="true" />
        Edit details
      </Button>
      {/* The form only exists while the dialog is open, so it always starts from the details. */}
      <Dialog open={isOpen} onOpenChange={setIsOpen} title="Edit details">
        <PlaylistDetailsForm
          initial={details}
          submitLabel="Save"
          onSubmit={onEdit}
          onClose={() => setIsOpen(false)}
        />
      </Dialog>
    </>
  );
};
