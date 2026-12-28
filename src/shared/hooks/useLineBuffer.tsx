import { useCallback, useState } from "react";

/**
 * Text kept to its last `maxSize` characters, cut at a line break when one
 * leaves the rest within the size.
 */
export const useLineBuffer = (maxSize: number) => {
  const [buffer, setBuffer] = useState("");

  const addToBuffer = useCallback(
    (newContent: string) => {
      setBuffer((prevBuffer) => {
        const updatedBuffer = prevBuffer + newContent;
        if (updatedBuffer.length <= maxSize) return updatedBuffer;

        // Drops the oldest whole lines until the rest fits: keeps what follows
        // the first line break that leaves at most maxSize characters, in one
        // pass instead of one split and join per dropped line. Without such a
        // break—or when the only matching break is a trailing newline at the
        // very end of an oversized line—keeps the end of that line instead of
        // emptying the view
        const cut = updatedBuffer.indexOf(
          "\n",
          updatedBuffer.length - maxSize - 1,
        );
        return cut === -1 || cut === updatedBuffer.length - 1
          ? updatedBuffer.slice(-maxSize)
          : updatedBuffer.slice(cut + 1);
      });
    },
    [maxSize],
  );

  // A new stream starts from an empty view, not after the previous one (FEA-14)
  const clearBuffer = useCallback(() => setBuffer(""), []);

  return { buffer, addToBuffer, clearBuffer };
};
