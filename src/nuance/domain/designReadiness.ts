/** Derive access from the current owner's loaded libraries; never persist an unlock flag. */
export function designIsReady({ signedIn, loading, error, colors, fonts, forms }: {
  signedIn: boolean; loading: boolean; error: boolean; colors: number; fonts: number; forms: number;
}): boolean {
  return signedIn && !loading && !error && colors > 0 && fonts > 0 && forms > 0;
}
