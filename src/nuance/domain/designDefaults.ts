import { createBordersStudy } from "./formStudies";

/** A built-in Design choice, snapshotted like any other Form study without using a saved slot. */
export const NO_BORDERS_ID = "00000000-0000-4000-8000-000000000001";
export const createNoBordersStudy = () => createBordersStudy(NO_BORDERS_ID, "No borders", {
  widths: { "border-size-01": "none", "border-size-02": "none", "border-size-03": "none" },
  style: "solid", colorRole: "subtle",
});
