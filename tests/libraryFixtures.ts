import type { FormStudies } from "../src/nuance/account/useFormStudies";
import type { TypefaceFavorites } from "../src/nuance/account/useTypefaceFavorites";

const unavailable = async (): Promise<never> => { throw new Error("No account in this rendering fixture."); };
export const emptyFormStudies: FormStudies = {
  saved: [], loading: false, error: "", refresh: async () => {}, save: unavailable, remove: async () => {},
};
export const emptyTypefaceFavorites: TypefaceFavorites = {
  saved: [], loading: false, error: "", refresh: async () => {}, save: async () => {}, remove: async () => {},
};

export const emptySavedDesigns: import("../src/nuance/account/useSavedDesigns").SavedDesigns = {
  saved: [], loading: false, error: "", refresh: async () => {}, save: unavailable, remove: async () => {},
};
