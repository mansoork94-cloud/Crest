'use client';

export function patchFirestoreMutations() {
  // Safe NO-OP to prevent mutating frozen ES module getters
  return;
}
