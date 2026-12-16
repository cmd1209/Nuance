begin;

-- Gradients reuse private Form documents, per-component quotas, and immutable design snapshots.
alter table public.form_studies
    drop constraint form_studies_setting_check,
    add constraint form_studies_setting_check check (setting in (
    'sizing', 'spacing', 'grids', 'containers', 'aspect-ratios', 'density',
    'radii', 'borders', 'strokes', 'dividers', 'shape-language',
    'shadows', 'elevation', 'opacity', 'blur', 'surface-treatment', 'gradients',
    'motion', 'easing', 'transition-durations', 'interaction-states', 'buttons'
));

commit;
