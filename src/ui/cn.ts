import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Joins class names; when two Tailwind classes conflict, the last one wins. */
export const cn = (...classes: ClassValue[]) => twMerge(clsx(classes));
