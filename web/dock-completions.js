// Each Dock click acknowledges the completion that was visible when clicked.
// A later turn in the same session gets a new id, even during an app switch.
export class DockCompletions extends Map {
  add(session, bundle) {
    this.set(session, { bundle, id: crypto.randomUUID() });
  }

  targets() {
    const first = new Map();
    for (const { bundle, id } of this.values()) {
      if (!first.has(bundle)) first.set(bundle, id);
    }
    return first;
  }

  acknowledge(id) {
    for (const [session, completion] of this) {
      if (completion.id === id) return this.delete(session);
    }
    return false;
  }
}
