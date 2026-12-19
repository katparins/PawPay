import { useEffect, useState } from "react";
import { useApp } from "../state/AppContext";

const cache = new Map();

/** Block number → timestamp (seconds), cached. */
export function useBlockTimes(numbers) {
  const { readProvider } = useApp();
  const list = [...new Set(numbers.filter((n) => n !== undefined && n !== null))];
  const key = list.join(",");
  const [times, setTimes] = useState(() => Object.fromEntries(list.filter((n) => cache.has(n)).map((n) => [n, cache.get(n)])));
  useEffect(() => {
    if (!readProvider) return;
    let alive = true;
    (async () => {
      await Promise.all(
        list
          .filter((n) => !cache.has(n))
          .map(async (n) => {
            const blk = await readProvider.getBlock(n).catch(() => null);
            if (blk) cache.set(n, blk.timestamp);
          })
      );
      if (alive) setTimes(Object.fromEntries(list.filter((n) => cache.has(n)).map((n) => [n, cache.get(n)])));
    })();
    return () => {
      alive = false;
    };
  }, [readProvider, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return times;
}
