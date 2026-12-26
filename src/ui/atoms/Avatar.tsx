import { Avatar as RadixAvatar } from "radix-ui";

type AvatarProps = {
  /** Read by screen readers. */
  name: string;
  /** Until it has loaded, or without it, the initial of the name is shown. */
  imageUrl?: string;
};

/** The picture of a user. */
export const Avatar = ({ name, imageUrl }: AvatarProps) => (
  <RadixAvatar.Root
    role="img"
    aria-label={name}
    title={name}
    className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-semibold text-foreground select-none"
  >
    <RadixAvatar.Image src={imageUrl} alt="" className="size-full object-cover" />
    {/* Not `name[0]`, which would cut an emoji in two. */}
    <RadixAvatar.Fallback>{[...name][0]?.toUpperCase()}</RadixAvatar.Fallback>
  </RadixAvatar.Root>
);
