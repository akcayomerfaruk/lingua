-- The label palette became calmer. Labels keep their colour name and take its new tone;
-- a colour from outside the old palette stays as it is.
update labels
set color = palette.new_color
from (values
    ('#ef4444', '#b5675a'),
    ('#f97316', '#c58a5e'),
    ('#eab308', '#c2a45c'),
    ('#22c55e', '#6f9673'),
    ('#06b6d4', '#5f9a98'),
    ('#3b82f6', '#6488a6'),
    ('#8b5cf6', '#8779a5'),
    ('#ec4899', '#b97c93'),
    ('#64748b', '#77827b')
) as palette (old_color, new_color)
where labels.color = palette.old_color;
