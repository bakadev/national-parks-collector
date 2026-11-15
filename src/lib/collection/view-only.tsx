"use client";

import { createContext, useContext } from "react";

const ViewOnlyContext = createContext(false);

/** Marks a subtree as showing someone else's collection: nothing in it can collect. */
export const ViewOnlyProvider = ViewOnlyContext.Provider;

export const useViewOnly = () => useContext(ViewOnlyContext);
