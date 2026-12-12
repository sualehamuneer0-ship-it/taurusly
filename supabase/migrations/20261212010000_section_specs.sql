-- Details the storefront generator needs to re-render each section exactly as designed.
-- rail hoodies: the product page reads images.front
update public.products set images = images || jsonb_build_object('front', images->>'main') where collection = 'rail' and not (images ? 'front');

-- beauty: struck-through "was" price
update public.products set spec = spec || '{"compare_at":39.99}' where id = 'radiance-serum';
update public.products set spec = spec || '{"compare_at":26.99}' where id = 'velvet-matte-lipstick';
update public.products set spec = spec || '{"compare_at":44.99}' where id = 'hydra-cream';
update public.products set spec = spec || '{"compare_at":32.99}' where id = 'nourishing-hair-oil';

-- fragrance: label + which of the page's bottle drawings to use (when there is no photo)
update public.products set spec = spec || '{"tag":"Women","bottle":0}' where id = 'taurusly-peach';
update public.products set spec = spec || '{"tag":"Women","bottle":1}' where id = 'taurusly-blossom';
update public.products set spec = spec || '{"tag":"Men","bottle":2}'   where id = 'taurusly-teal';
update public.products set spec = spec || '{"tag":"Men","bottle":3}'   where id = 'taurusly-glacier';
update public.products set spec = spec || '{"tag":"Men","bottle":4}'   where id = 'taurusly-crown';

-- footwear: subtitle, accent colour, and the page's real shoe sizes
update public.products set spec = spec || '{"subtitle":"Air Cushion","accent":"#ff5a3c"}' where id = 'ember-270';
update public.products set spec = spec || '{"subtitle":"LED Midsole","accent":"#35e0c0"}' where id = 'aurora-glow';
update public.products set spec = spec || '{"subtitle":"Open Frame","accent":"#ff9a1f"}'  where id = 'vortex-hollow';
update public.products set sizes = array['7','7.5','8','8.5','9'] where collection = 'footwear';
