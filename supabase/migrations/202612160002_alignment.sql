begin;

-- Alignment uses existing private Form storage and per-component quotas.
alter table public.form_studies
    drop constraint form_studies_setting_check,
    add constraint form_studies_setting_check check (setting in (
    'sizing', 'spacing', 'grids', 'containers', 'aspect-ratios', 'density', 'alignment',
    'radii', 'borders', 'strokes', 'dividers', 'shape-language',
    'shadows', 'elevation', 'opacity', 'blur', 'surface-treatment', 'gradients',
    'motion', 'easing', 'transition-durations', 'interaction-states', 'buttons'
));

commit;
