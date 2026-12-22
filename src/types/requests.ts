export type RequestStatus = "idle" | "pending" | "success" | "error";

/** Some consecutive items of a list that is loaded progressively. */
export interface ListPage<T> {
  items: T[];
  /** Where the next page starts. Undefined on the last one. */
  nextCursor?: number;
}
