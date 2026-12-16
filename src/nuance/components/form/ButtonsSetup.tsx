import { useLayoutEffect, useRef, useState, type ComponentProps, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, Check, Plus } from "lucide-react";
import { buttonOptions, type ButtonIcon, type ButtonOptions, type ButtonSize, type ButtonVariant } from "../../domain/buttons";
import { previewColors } from "../../domain/designPreview";
import { spacingForSizing } from "../../domain/formStudies";
import { Button } from "../Button";
import { ButtonsEditor } from "./ButtonsEditor";
import { StudyButton, StudyButtonProvider } from "./StudyButton";

type Step = "start" | "base" | "second-question" | "second" | "third-question" | "third" | "icons" | "variants" | "review";
const TITLES: Record<Step, string> = {
  start: "Let’s create a button.", base: "Start with your first button.",
  "second-question": "Do you need more than one size?", second: "Create a smaller button.",
  "third-question": "Do you need more than two sizes?", third: "Create a larger button.",
  icons: "Does your button need an icon?", variants: "Which styles do you need?", review: "Your button family.",
};
const DESCRIPTIONS: Record<Step, string> = {
  start: "Begin with one button. We’ll add sizes and variants as you need them.",
  base: "Set the proportions for your everyday button. This will be your medium size.",
  "second-question": "A smaller button can help with compact layouts and secondary actions.",
  second: "Give compact actions a little less space. Your medium button stays as you designed it.",
  "third-question": "A larger button can give your main actions more presence.",
  third: "Give prominent actions more room. Each size keeps its own proportions.",
  icons: "Keep the text-only button, and add any icon variations you need.",
  variants: "Primary is your starting point. Add secondary, outline, ghost or link styles.",
  review: "Try your sizes, styles and states. You can return to any decision before saving.",
};
const ICON_LABELS: Record<ButtonIcon, string> = { none: "Without icon", leading: "Leading icon", trailing: "Trailing icon", only: "Icon only" };
const STYLE_LABELS: Record<ButtonVariant, string> = { primary: "Primary", secondary: "Secondary", outline: "Outline", ghost: "Ghost", link: "Link" };

export function ButtonsSetup(props: ComponentProps<typeof ButtonsEditor> & { existing: boolean }) {
  const { value, onChange, onValidityChange, existing, ...editorProps } = props;
  const [step, setStep] = useState<Step>(existing ? "review" : "start");
  const [pixelsValid, setPixelsValid] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  const options = buttonOptions(value);
  const dimensions: Partial<Record<Step, ButtonSize>> = { base: "medium", second: "small", third: "large" };
  const dimensionSize = dimensions[step];
  const sizing = props.studies.find(study => study.id === props.sourceId);
  const colors = previewColors();
  useLayoutEffect(() => { onValidityChange(step === "review" && pixelsValid); }, [step, pixelsValid, onValidityChange]);
  useLayoutEffect(() => {
    if (previousStep.current !== step) heading.current?.focus({ preventScroll: true });
    previousStep.current = step;
  }, [step]);

  function updateOptions(next: Partial<ButtonOptions>) {
    onChange({ ...value, options: { ...options, ...next } });
  }
  function toggleIcon(icon: ButtonIcon) {
    updateOptions({ icons: options.icons.includes(icon) ? options.icons.filter(item => item !== icon) : [...options.icons, icon] });
  }
  function toggleVariant(variant: ButtonVariant) {
    updateOptions({ variants: options.variants.includes(variant) ? options.variants.filter(item => item !== variant) : [...options.variants, variant] });
  }
  function goBack() {
    const previous: Record<Step, Step> = {
      start: "start", base: "start", "second-question": "base", second: "second-question", "third-question": "second",
      third: "third-question", icons: options.sizes.includes("large") ? "third" : options.sizes.includes("small") ? "third-question" : "second-question",
      variants: "icons", review: "variants",
    };
    setStep(previous[step]);
  }
  function preview(icon: ButtonIcon = "none", variant: ButtonVariant = "primary") {
    return <StudyButton interactive={false} variant={variant} iconOnly={icon === "only"} label={icon === "only" ? "Add item" : undefined}>
      {icon === "only" ? <Plus aria-hidden="true" /> : <>{icon === "leading" && <Plus aria-hidden="true" />}Continue{icon === "trailing" && <ArrowRight aria-hidden="true" />}</>}
    </StudyButton>;
  }
  const progress = step === "start" || step === "base" ? 0 : step.includes("second") || step.includes("third") ? 1 : step === "icons" || step === "variants" ? 2 : 3;
  return <section className="interface-editor buttons-setup" aria-label="Create a button family">
    <ol className="buttons-setup__progress" aria-label="Button setup progress">
      {["Button", "Sizes", "Variants", "Review"].map((label, index) => <li key={label} aria-current={progress === index ? "step" : undefined} data-complete={index < progress || undefined}>
        <span className="buttons-setup__step-number">{index < progress ? <Check size={14} aria-hidden="true" /> : index + 1}</span>{label}
      </li>)}
    </ol>
    <header className="buttons-setup__heading">
      <h3 ref={heading} tabIndex={-1}>{TITLES[step]}</h3>
      <p>{DESCRIPTIONS[step]}</p>
    </header>
    {(step === "start" || step === "second-question" || step === "third-question" || step === "icons" || step === "variants") &&
      <StudyButtonProvider buttons={{ values: { ...value, options: undefined } }} sizing={sizing} spacing={spacingForSizing(sizing)}>
        <div className="buttons-setup__canvas" style={{ "--button-sample-bg": colors.background, "--button-sample-ink": colors.ink } as CSSProperties}>
          {step === "icons" || step === "variants" ? <div className="buttons-setup__choices">
            {(step === "icons" ? (["none", "leading", "trailing", "only"] as const) : (["primary", "secondary", "outline", "ghost", "link"] as const)).map(choice => {
              const isIcon = step === "icons";
              const included = isIcon ? options.icons.includes(choice as ButtonIcon) : options.variants.includes(choice as ButtonVariant);
              const required = choice === "none" || choice === "primary";
              return <label key={choice} className="buttons-setup__choice" data-selected={included || undefined}>
                <span className="buttons-setup__choice-preview" aria-hidden="true">{isIcon ? preview(choice as ButtonIcon) : preview("none", choice as ButtonVariant)}</span>
                <span className="buttons-setup__choice-label"><input type="checkbox" checked={included} disabled={required} aria-label={isIcon ? ICON_LABELS[choice as ButtonIcon] : STYLE_LABELS[choice as ButtonVariant]}
                  onChange={() => isIcon ? toggleIcon(choice as ButtonIcon) : toggleVariant(choice as ButtonVariant)} />
                  {isIcon ? ICON_LABELS[choice as ButtonIcon] : STYLE_LABELS[choice as ButtonVariant]}{required && <span className="buttons-setup__included">Included</span>}
                </span>
              </label>;
            })}
          </div> : <div className="buttons-setup__size-preview">
            {(step === "start" ? ["medium" as const] : options.sizes).map(size => <div key={size}><StudyButtonProvider buttons={{ values: value }} sizing={sizing} spacing={spacingForSizing(sizing)} size={size}>{preview()}</StudyButtonProvider>
              <span>{size[0].toUpperCase() + size.slice(1)}</span></div>)}
          </div>}
        </div>
      </StudyButtonProvider>}
    {(dimensionSize || step === "review") && <ButtonsEditor key={dimensionSize ?? "review"} {...editorProps} value={value} onChange={onChange}
      dimensionSize={dimensionSize} onValidityChange={setPixelsValid} />}
    {step === "review" && <div className="buttons-setup__summary" aria-label="Button family summary">
      <Button onClick={() => setStep("second-question")}>{options.sizes.length} {options.sizes.length === 1 ? "size" : "sizes"} · Edit sizes</Button>
      <Button onClick={() => setStep("icons")}>{options.icons.length} {options.icons.length === 1 ? "icon option" : "icon options"} · Edit icons</Button>
      <Button onClick={() => setStep("variants")}>{options.variants.length} {options.variants.length === 1 ? "style" : "styles"} · Edit styles</Button>
    </div>}
    <footer className="buttons-setup__actions">
      {step !== "start" && step !== "review" && <Button leadingIcon={<ArrowLeft size={16} aria-hidden="true" />} onClick={goBack}>Back</Button>}
      {step === "start" && <Button variant="primary" trailingIcon={<ArrowRight size={16} aria-hidden="true" />} onClick={() => {
        updateOptions({ sizes: ["medium"], variants: ["primary"], icons: ["none"] }); setStep("base");
      }}>Create a button</Button>}
      {dimensionSize && <Button variant="primary" disabled={!pixelsValid} trailingIcon={<ArrowRight size={16} aria-hidden="true" />}
        onClick={() => setStep(step === "base" ? "second-question" : step === "second" ? "third-question" : "icons")}>Continue</Button>}
      {step === "second-question" && <>
        <Button onClick={() => { updateOptions({ sizes: ["medium"] }); setStep("icons"); }}>No, one size is enough</Button>
        <Button variant="primary" onClick={() => { updateOptions({ sizes: ["small", "medium"] }); setStep("second"); }}>Yes, add a second size</Button>
      </>}
      {step === "third-question" && <>
        <Button onClick={() => { updateOptions({ sizes: ["small", "medium"] }); setStep("icons"); }}>No, two sizes are enough</Button>
        <Button variant="primary" onClick={() => { updateOptions({ sizes: ["small", "medium", "large"] }); setStep("third"); }}>Yes, add a third size</Button>
      </>}
      {step === "icons" && <Button variant="primary" trailingIcon={<ArrowRight size={16} aria-hidden="true" />} onClick={() => setStep("variants")}>Continue to styles</Button>}
      {step === "variants" && <Button variant="primary" trailingIcon={<ArrowRight size={16} aria-hidden="true" />} onClick={() => setStep("review")}>Review button family</Button>}
    </footer>
  </section>;
}
