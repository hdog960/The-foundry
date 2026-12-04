export function commerceState(store, namespace, initial) {
  let local = structuredClone(initial);
  return {
    read() { return store ? store.read(namespace,initial) : structuredClone(local); },
    update(change) {
      if (store) return store.update(namespace,initial,change);
      const draft = structuredClone(local);
      const outcome = change(draft);
      local = draft;
      return outcome;
    }
  };
}

export function trustedTimestamp(state, value, minimum, maximum) {
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum ||
      (state.highWater !== null && value < state.highWater)) return null;
  state.highWater = value;
  return value;
}
