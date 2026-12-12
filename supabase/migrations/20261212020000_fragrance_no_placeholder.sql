-- Fragrance bottles are drawings on the page; "no photo" means the drawing is used.
update public.products set images = '{}'::jsonb where collection = 'fragrance' and images->>'main' = 'assets/fragrance-bottle.svg';
