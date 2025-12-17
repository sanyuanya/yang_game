import type { ClassValue } from "clsx";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

// Tailwind 类名合并：用于 shadcn/ui 组件（避免 className 冲突）
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
