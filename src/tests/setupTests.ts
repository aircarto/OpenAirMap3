import { afterEach } from "vitest";

// Aucun test ne doit joindre une vraie API : un appel non simulé est rejeté.
globalThis.fetch = (input) => {
  const url = input instanceof Request ? input.url : String(input);
  const error = new Error(`Appel réseau non simulé : ${url}`);
  console.error(error.message);
  return Promise.reject(error);
};

// Les tests tournent sous Node ; ceux qui ont besoin du DOM le demandent en
// première ligne par `// @vitest-environment jsdom`. Eux seuls paient le
// chargement de Testing Library.
if (typeof document !== "undefined") {
  await import("@testing-library/jest-dom/vitest");
  const { cleanup } = await import("@testing-library/react");
  afterEach(cleanup);
}
