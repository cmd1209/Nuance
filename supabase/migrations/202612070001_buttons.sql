-- Buttons reuse Form study ownership, quotas, and JSON document storage.
alter table public.form_studies
    drop constraint form_studies_setting_check,
    add constraint form_studies_setting_check check (setting in (
    'sizing', 'spacing', 'grids', 'containers', 'aspect-ratios', 'density',
    'radii', 'borders', 'strokes', 'dividers', 'shape-language',
    'shadows', 'elevation', 'opacity', 'blur', 'surface-treatment',
    'motion', 'easing', 'transition-durations', 'interaction-states', 'buttons'
));
