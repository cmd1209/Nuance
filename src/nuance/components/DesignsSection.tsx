import { Pencil } from "lucide-react";
import type { TypefaceFavorites } from "../account/useTypefaceFavorites";
import type { FormStudies } from "../account/useFormStudies";
import type { Account } from "../account/useAccount";
import type { FoundationSectionId } from "../domain/categories";
import { paletteAttribution } from "../domain/composition";
import { FORM_GROUPS } from "../domain/form";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { SectionLayout } from "./SectionLayout";
import { CollectionGrid } from "./CollectionGrid";
import { IngredientCard } from "./IngredientCard";
import { DesignTypefaceCard } from "./types/DesignTypefaceCard";
import { FormSettingIcon } from "./form/FormSettingIcon";

/** Layout foundation, using the same account-owned ingredients as their editors. */
export function DesignsSection({ account, hidden, onSavedColors, onExploreColors, onVisit, onSignIn, favorites, studies }: {
  favorites: Pick<TypefaceFavorites, "saved">; studies: Pick<FormStudies, "saved">; account: Account; hidden: boolean;
  onSavedColors: () => void; onExploreColors: () => void; onVisit: (section: FoundationSectionId) => void; onSignIn: () => void;
}) {
  return <SectionLayout hidden={hidden} title="Design" headingId="designs-heading"
    description="Start with your saved colors and typefaces, then bring in Form components to shape your design.">
    <div className="designs-ingredients" aria-label="Design ingredients">
      <section className="designs-ingredient" aria-labelledby="design-colors-heading">
        <header className="designs-ingredient__heading">
          <h2 id="design-colors-heading">Color</h2>
          <div className="designs-ingredient__actions">
            <span className="designs-ingredient__count">{account.saved.length} saved</span>
            <Button aria-label="Edit saved colors" title="Edit saved colors" onClick={account.saved.length ? onSavedColors : onExploreColors}
              leadingIcon={<Pencil size={16} aria-hidden="true" />} />
          </div>
        </header>
        {account.authLoading || account.user && account.dataLoading && !account.saved.length ? <p role="status">Loading saved colors…</p>
          : !account.user ? <EmptyState message="Sign in to access your saved palettes." action={<Button onClick={onSignIn}>Sign in</Button>} />
          : <>
            {account.error && <div><p role="alert">{account.error}</p><Button disabled={account.dataLoading} onClick={() => { void account.refresh(); }}>Try again</Button></div>}
            {account.saved.length > 0 ? <CollectionGrid items={account.saved} className="designs-ingredient-grid" label="Available saved palettes"
              renderItem={item => <div className="ingredient-card designs-color-swatches" role="img"
                title={paletteAttribution(item.composition)}
                aria-label={`${paletteAttribution(item.composition)}: ${item.composition.colors.map(color => color.hex).join(", ")}`}>
                {item.composition.colors.map(color => <span key={color.id}
                  title={`${paletteAttribution(item.composition)} · ${color.hex}`} style={{ backgroundColor: color.hex }} />)}
              </div>} /> : !account.error && <p className="designs-ingredient__empty">No saved palettes yet.</p>}
          </>}
      </section>
      <section className="designs-ingredient" aria-labelledby="design-types-heading">
        <header className="designs-ingredient__heading">
          <h2 id="design-types-heading">Type</h2>
          <div className="designs-ingredient__actions">
            <span className="designs-ingredient__count">{favorites.saved.length} saved</span>
            <Button aria-label="Edit saved typefaces" title="Edit saved typefaces" onClick={() => onVisit("types")}
              leadingIcon={<Pencil size={16} aria-hidden="true" />} />
          </div>
        </header>
        {favorites.saved.length ? <CollectionGrid items={favorites.saved} className="designs-ingredient-grid" label="Available saved typefaces"
          renderItem={item => <DesignTypefaceCard item={item} active={!hidden} />} />
          : <p className="designs-ingredient__empty">No saved typefaces yet.</p>}
      </section>
      <section className="designs-ingredient designs-ingredient--form" aria-labelledby="design-form-heading">
        <header className="designs-ingredient__heading">
          <h2 id="design-form-heading">Form</h2>
          <div className="designs-ingredient__actions">
            <span className="designs-ingredient__count">{studies.saved.length} saved</span>
            <Button aria-label="Edit saved Form components" title="Edit saved Form components" onClick={() => onVisit("form")}
              leadingIcon={<Pencil size={16} aria-hidden="true" />} />
          </div>
        </header>
        <div className="designs-form-groups">
          {FORM_GROUPS.map(group => {
            const items = studies.saved.filter(item => (group.settings as readonly string[]).includes(item.document.setting));
            return <section key={group.id} className="designs-form-group" aria-labelledby={`design-form-${group.id}`}>
              <h3 id={`design-form-${group.id}`}>{group.title}</h3>
              {items.length ? <CollectionGrid items={items.map(item => ({ ...item, id: item.document.id }))} className="designs-ingredient-grid" label={`${group.title} components`}
                renderItem={item => <IngredientCard icon={<FormSettingIcon setting={item.document.setting} />} name={item.document.name} />} />
                : <p className="designs-ingredient__empty">No saved components yet.</p>}
            </section>;
          })}
        </div>
      </section>
    </div>
  </SectionLayout>;
}
