import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Natural content flow shared by Colors and future sections; no viewport sizing here. */
export function SectionLayout({ title, headingId, navigation, headingActions, description, children, notice, hidden = false, className = "" }: {
  title: string; headingId: string; navigation?: ReactNode; headingActions?: ReactNode; description: ReactNode; children: ReactNode; notice?: string; hidden?: boolean;
  className?: string;
}) {
  const section = useRef<HTMLElement>(null), heading = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (hidden || !heading.current || !section.current) return;
    const element = heading.current, root = section.current;
    const measure = () => root.style.setProperty("--section-heading-height", `${element.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hidden]);
  return <section ref={section} hidden={hidden} className={`section-layout${className ? ` ${className}` : ""}`} aria-labelledby={headingId}>
    <div ref={heading} className={`section-layout__heading${headingActions ? " section-layout__heading--split" : ""}`}>
      {headingActions ? <>
        <div className="section-layout__primary"><h1 id={headingId} tabIndex={-1}>{title}</h1>{navigation}</div>
        {headingActions}
      </> : <><h1 id={headingId} tabIndex={-1}>{title}</h1>{navigation}</>}
    </div>
    {description && <p className="section-layout__description">{description}</p>}
    <div className="section-layout__content">{children}</div>
    <p className="section-layout__notice" role="status">{notice}</p>
  </section>;
}
