"use client";

import { useContext } from "react";
import {
  CurrentUserContext,
  type CurrentUserContextValue,
} from "@/contexts/CurrentUserContext";

/**
 * useCurrentUser
 * Engineered by Programmer Ovada Dharma Yudha
 *
 * Consumes the global CurrentUserContext to prevent redundant Supabase queries
 * on every page navigation. Returns cached session, role, profile, and kkId.
 */
export function useCurrentUser(): CurrentUserContextValue {
  return useContext(CurrentUserContext);
}
