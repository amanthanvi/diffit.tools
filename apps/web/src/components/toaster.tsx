"use client";

/**
 * Client boundary for the toast viewport.
 *
 * The root layout is a server component, and `@diffit/ui`'s barrel pulls in
 * modules that call React hooks at module scope. Importing the barrel from a
 * client component keeps it out of the server graph.
 */
export { Toaster } from "@diffit/ui";
