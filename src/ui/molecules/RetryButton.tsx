import { Button } from "../atoms/Button";

/** Goes with the message of a part of a page that could not be loaded. */
export const RetryButton = ({ onClick }: { onClick: () => void }) => (
  <Button variant="secondary" size="sm" onClick={onClick}>
    Try again
  </Button>
);
