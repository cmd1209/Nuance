import type { TypefaceFavorites } from "../account/useTypefaceFavorites";
import type { FormStudies } from "../account/useFormStudies";
import type { Account } from "../account/useAccount";
import type { FoundationSectionId } from "../domain/categories";
import { paletteAttribution } from "../domain/composition";
import { FOUNDATION_SECTIONS } from "../domain/sections";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { SectionLayout } from "./SectionLayout";

/** Assembly foundation backed by the same libraries as the three editors. */
export function DesignsSection({ account, hidden, onSavedColors, onExploreColors, onVisit, onSignIn, favorites, studies }: {
  favorites: Pick<TypefaceFavorites, "saved">; studies: Pick<FormStudies, "saved">; account: Account; hidden: boolean; onSavedColors: () => void; onExploreColors: () => void;
  onVisit: (section: FoundationSectionId) => void; onSignIn: () => void;
}) {
  const ingredients = [
    { section: "types" as const, names: favorites.saved.map(item => ({ id: item.id, name: item.typeface.family })) },
    { section: "form" as const, names: studies.saved.map(item => ({ id: item.document.id, name: item.document.name })) },
  ];
  return <SectionLayout hidden={hidden} title="Design" headingId="designs-heading"
    description="Bring your favorite color, type, and form selections together. Combine your selections to create a design system that's uniquely yours.">
    <div className="designs-assembly">
      <h2>Your Design</h2>
      <ol className="designs-ingredients" aria-label="Design ingredients">
        <li className="designs-ingredient">
          <h3>Color</h3>
          {account.authLoading || account.user && account.dataLoading && !account.saved.length ? <p role="status">Loading saved colors…</p>
            : !account.user ? <EmptyState message="Sign in to access your saved palettes." action={<Button onClick={onSignIn}>Sign in</Button>} />
            : <>
              {account.error && <div><p role="alert">{account.error}</p><Button disabled={account.dataLoading} onClick={() => { void account.refresh(); }}>Try again</Button></div>}
              {account.saved.length > 0 ? <>
                <p>{account.saved.length} {account.saved.length === 1 ? "saved palette available" : "saved palettes available"}</p>
                <ul className="designs-saved-colors" aria-label="Available saved palettes">
                  {account.saved.map(item => <li key={item.id}>{paletteAttribution(item.composition)}</li>)}
                </ul>
                <Button onClick={onSavedColors}>View saved colors</Button>
              </> : !account.error && <EmptyState message="No saved palettes yet. Save a color composition to use it here."
                action={<Button onClick={onExploreColors}>Explore colors</Button>} />}
            </>}
        </li>
        {ingredients.map(({ section, names }) => <li key={section} className="designs-ingredient">
          <h3>{FOUNDATION_SECTIONS[section].title}</h3>
          {names.length > 0 ? <>
            <p>{names.length} saved {section === "types" ? names.length === 1 ? "typeface" : "typefaces" : names.length === 1 ? "Form study" : "Form studies"} available</p>
            <ul>{names.map(({ id, name }) => <li key={id}>{name}</li>)}</ul>
          </> : <p>Save {section === "types" ? "a typeface" : "a Form study"} to use it here.</p>}
          <Button onClick={() => onVisit(section)}>Go to {FOUNDATION_SECTIONS[section].title}</Button>
        </li>)}
      </ol>
    </div>
  </SectionLayout>;
}
