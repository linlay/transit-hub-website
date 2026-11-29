import { useState } from "react";
import type { APIKey } from "./types";

export function useKeySelection(visibleKeys: readonly APIKey[]) {
  const [selecting, setSelecting] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState(() => new Map<string, APIKey>());
  const allVisibleSelected = visibleKeys.length > 0 && visibleKeys.every(key => selectedKeys.has(key.id));

  function clearSelection() {
    setSelectedKeys(new Map());
  }

  function toggleSelectionMode() {
    setSelecting(value => !value);
    clearSelection();
  }

  function toggleSelection(key: APIKey) {
    setSelectedKeys(current => {
      const next = new Map(current);
      if (next.has(key.id)) next.delete(key.id);
      else next.set(key.id, key);
      return next;
    });
  }

  function toggleAllVisible() {
    setSelectedKeys(current => {
      const next = new Map(current);
      const remove = visibleKeys.every(key => current.has(key.id));
      for (const key of visibleKeys) {
        if (remove) next.delete(key.id);
        else next.set(key.id, key);
      }
      return next;
    });
  }

  return { selecting, selectedKeys, allVisibleSelected, clearSelection, toggleSelectionMode, toggleSelection, toggleAllVisible };
}
