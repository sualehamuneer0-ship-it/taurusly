-- Footwear, Beauty, Fragrance and Accessories sections (one size; the storefront has no size picker for these).
insert into public.products (id,name,type,kind,price,currency,sizes,images,collection,sort_order) values
('radiance-serum','Radiance Serum','beauty','Beauty',29.99,'USD',array['One size'],'{"main": "assets/7b823498539e.jpg"}'::jsonb,'beauty',200),
('velvet-matte-lipstick','Velvet Matte Lipstick','beauty','Beauty',19.99,'USD',array['One size'],'{"main": "assets/9d2a52d294a0.jpg"}'::jsonb,'beauty',201),
('hydra-cream','Hydra Cream','beauty','Beauty',34.99,'USD',array['One size'],'{"main": "assets/164d2b934c84.jpg"}'::jsonb,'beauty',202),
('nourishing-hair-oil','Nourishing Hair Oil','beauty','Beauty',24.99,'USD',array['One size'],'{"main": "assets/c6405fd17313.jpg"}'::jsonb,'beauty',203),
('classic-logo-cap','Classic Logo Cap','accessories','Accessory',1499.0,'PKR',array['One size'],'{"main": "assets/5c45c2296ab3.jpg"}'::jsonb,'accessories',204),
('retro-sunglasses','Retro Sunglasses','accessories','Accessory',1799.0,'PKR',array['One size'],'{"main": "assets/3f7d1dbdf5fa.jpg"}'::jsonb,'accessories',205),
('satin-scrunchie','Satin Scrunchie','accessories','Accessory',499.0,'PKR',array['One size'],'{"main": "assets/c80066dd6546.jpg"}'::jsonb,'accessories',206),
('taurusly-tote-bag','Taurusly Tote Bag','accessories','Accessory',2499.0,'PKR',array['One size'],'{"main": "assets/a510952549b8.jpg"}'::jsonb,'accessories',207),
('bow-keychain','Bow Keychain','accessories','Accessory',599.0,'PKR',array['One size'],'{"main": "assets/b0e34b2de720.jpg"}'::jsonb,'accessories',208),
('cute-bow-socks','Cute Bow Socks','accessories','Accessory',799.0,'PKR',array['One size'],'{"main": "assets/5a9c3328bf0e.jpg"}'::jsonb,'accessories',209),
('taurusly-peach','Taurusly Peach','fragrance','Fragrance',8500.0,'PKR',array['One size'],'{"main": "assets/fragrance-bottle.svg"}'::jsonb,'fragrance',210),
('taurusly-blossom','Taurusly Blossom','fragrance','Fragrance',11500.0,'PKR',array['One size'],'{"main": "assets/fragrance-bottle.svg"}'::jsonb,'fragrance',211),
('taurusly-teal','Taurusly Teal','fragrance','Fragrance',7500.0,'PKR',array['One size'],'{"main": "assets/fragrance-bottle.svg"}'::jsonb,'fragrance',212),
('taurusly-glacier','Taurusly Glacier','fragrance','Fragrance',12500.0,'PKR',array['One size'],'{"main": "assets/fragrance-bottle.svg"}'::jsonb,'fragrance',213),
('taurusly-crown','Taurusly Crown','fragrance','Fragrance',14500.0,'PKR',array['One size'],'{"main": "assets/fragrance-bottle.svg"}'::jsonb,'fragrance',214),
('ember-270','Ember 270','footwear','Footwear',270.0,'USD',array['One size'],'{"main": "assets/736169e3b6a3.webp"}'::jsonb,'footwear',215),
('aurora-glow','Aurora Glow','footwear','Footwear',312.0,'USD',array['One size'],'{"main": "assets/42b01aadf6d5.webp"}'::jsonb,'footwear',216),
('vortex-hollow','Vortex Hollow','footwear','Footwear',298.0,'USD',array['One size'],'{"main": "assets/f81b4b9d35bf.webp"}'::jsonb,'footwear',217)
on conflict (id) do update set name=excluded.name,type=excluded.type,kind=excluded.kind,price=excluded.price,currency=excluded.currency,sizes=excluded.sizes,images=excluded.images,collection=excluded.collection,sort_order=excluded.sort_order;
