/**
 * Pure deterministic panel resolver for LOCK IN.
 * No DOM or browser globals; safe to execute directly under Node.
 */
export function selectPanel({ dockSelection = null, userInteraction = null, connectedIds = [] } = {}) {
  const connected = connectedIds instanceof Set ? connectedIds : new Set(connectedIds || []);
  const isValid = candidate => Boolean(
    candidate &&
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    connected.has(candidate.id) &&
    Number.isSafeInteger(candidate.seq) &&
    candidate.seq >= 0
  );
  const validDock = isValid(dockSelection) ? dockSelection : null;
  const validInteraction = isValid(userInteraction) ? userInteraction : null;

  if (validDock && validInteraction) {
    // The controller's ++seq allocator makes ties impossible. Fail open if
    // malformed/external input nevertheless presents equal sequence values.
    if (validDock.seq === validInteraction.seq) return null;
    return validDock.seq > validInteraction.seq ? validDock.id : validInteraction.id;
  }
  if (validDock) return validDock.id;
  if (validInteraction) return validInteraction.id;
  return null;
}
