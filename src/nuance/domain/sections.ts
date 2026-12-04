import type { FoundationSectionId } from "./categories";

export type SectionView = "explore" | "saved";
export type CreativeView = SectionView | "edit";

export interface FoundationSectionDefinition {
  title: string;
  descriptions: Record<CreativeView, string>;
  empty: Record<SectionView, string>;
}

/** Copy and structural configuration only; no invented selections or editor state. */
export const FOUNDATION_SECTIONS: Record<FoundationSectionId, FoundationSectionDefinition> = {
  types: {
    title: "Type",
    descriptions: {
      explore: "Explore typefaces and their character.",
      saved: "Your saved typefaces.",
      edit: "Try your own words.",
    },
    empty: {
      explore: "Typography exploration is coming soon.",
      saved: "No saved typefaces yet. Explore a font and save it to see it here.",
    },
  },
  form: {
    title: "Form",
    descriptions: {
      explore: "Explore spacing, shape and detail.",
      saved: "Your saved components.",
      edit: "Refine your component.",
    },
    empty: {
      explore: "Form exploration is coming soon: spacing, proportion, corners, borders, shadows, and effects.",
      saved: "Saved form configurations will appear here when Form exploration is available.",
    },
  },
};
