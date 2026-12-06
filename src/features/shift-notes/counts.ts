import { liveApi } from "../../liveApi";
import type { ShiftNoteStatus } from "../../types";

/** Count of notes in one status (one row fetched, `meta.total` read). Shared by the review page and the navigation badge. */
export const noteCountKey = (status: ShiftNoteStatus) => ["shift-notes", "count", status] as const;
export const fetchNoteCount = (status: ShiftNoteStatus) => liveApi.shiftNotes({ status, limit: 1 }).then((result) => result.meta.total);
