-- Venue-supplied photo for a deal (Ben's yes, 29 Nov 2026). Shown on deal cards,
-- deal pages and the weekly email only when set. https URLs only.
alter table specials add column if not exists image_url text;
alter table specials drop constraint if exists specials_image_url_https;
alter table specials add constraint specials_image_url_https check (image_url is null or image_url like 'https://%');
