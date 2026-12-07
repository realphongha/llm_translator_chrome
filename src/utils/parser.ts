// ─────────────────────────────────────────────
//  Response Parser
//  Maps <ID=N> tagged LLM output back to a dict
// ─────────────────────────────────────────────

/**
 * Parses the LLM response into a map of id → translated text.
 *
 * Expected format (explicit <ID=N>...</ID> blocks):
 *
 *   <ID=1>
 *   Translated paragraph one...
 *   </ID>
 *
 *   <ID=2>
 *   Translated paragraph two...
 *   </ID>
 *
 * Also tolerates </ID=N> closing tags, omitted closing tags (falls back to
 * the next <ID=M> or end of response), and case variations.
 */
export function parseTranslationResponse(
  response: string
): Map<number, string> {
  const result = new Map<number, string>();

  // Match opening <ID=N> and closing </ID> or </ID=N> markers (case-insensitive)
  const idPattern = /<ID=(\d+)>/gi;
  const closePattern = /<\/ID(?:\s*=\s*\d+)?\s*>/i;

  const parts: { id: number; tagStart: number; contentStart: number }[] = [];
  let match: RegExpExecArray | null;

  while ((match = idPattern.exec(response)) !== null) {
    parts.push({
      id: parseInt(match[1], 10),
      tagStart: match.index,
      contentStart: match.index + match[0].length,
    });
  }

  for (let i = 0; i < parts.length; i++) {
    const { id, contentStart } = parts[i];
    const nextOpenPos = i + 1 < parts.length ? parts[i + 1].tagStart : response.length;
    const rawBlock = response.slice(contentStart, nextOpenPos);

    // Stop at closing </ID> or </ID=N> if present; otherwise keep up to nextOpenPos
    const closeMatch = closePattern.exec(rawBlock);
    const blockContent = closeMatch ? rawBlock.slice(0, closeMatch.index) : rawBlock;

    const text = blockContent.trim();
    if (text.length > 0) {
      result.set(id, text);
    }
  }

  return result;
}

/**
 * Merges split paragraph parts back into a single translation.
 *
 * @param translations - Map of id → translation (may contain split part IDs)
 * @param splitMap - Map of originalId → { partIds }
 */
export function mergeSplitTranslations(
  translations: Map<number, string>,
  splitMap: Map<number, { originalId: number; partIds: number[] }>
): Map<number, string> {
  const merged = new Map(translations);

  for (const [originalId, splitInfo] of splitMap) {
    const parts = splitInfo.partIds.map((pid) => translations.get(pid) ?? "");
    if (parts.some((p) => p.length > 0)) {
      merged.set(originalId, parts.join("\n\n"));
      // Remove split parts from the map
      for (const pid of splitInfo.partIds) {
        merged.delete(pid);
      }
    }
  }

  return merged;
}
