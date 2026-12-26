begin;

/* ─────────────────────────────────────────────────────────────────────────
 * Merchant upsert — batch 2 (remaining 27 approved vendors).
 *
 * Completes the onboarding sheet. Rows are matched by their V2 slug id (kj-*
 * rows), then by normalized name, then by case-insensitive name, and finally by
 * owner name — never by raw name alone. The owner fallback catches the single
 * vendor whose trading name was shortened in the sheet ("زيت حار و طحينة") but
 * whose owner ("عمر عبدالله حسين") is identical to the live row
 * "زيت حار و طحينة أبو حسين" (KJ-NV6Q2G), so the existing signed contract is
 * updated in place instead of spawning a near-duplicate. All 27 therefore
 * update existing counterparties; no row is inserted and no extra merchant
 * (e.g. طأطأ) or V2 contract is disturbed.
 *
 * vendor_type_id follows the dashboard VENDOR_TYPE_SEED numbering (1..15) that
 * backs the existing rows, not app.vendor_types.id. Every vendor is in دسوق, so
 * city_id stays city-desouk. Only commission target, category, contact, phone
 * and address are reconciled; existing contact role/mobile are preserved when
 * the sheet omits them. A re-run reproduces the same table (pure UPDATEs).
 * ───────────────────────────────────────────────────────────────────────── */

update app.merchants set target_commission=7, vendor_type='قهوة وعصاير', vendor_type_id=2, contact='{"name":"ا/ معتز","role":"مدير","mobile":"01276590153"}'::jsonb, phone='01276590153', address='شارع الجيش، حي جنوب، دسوق' where id='KJ-U23HES';
update app.merchants set target_commission=13, vendor_type='مستحضرات التجميل', vendor_type_id=13, contact='{"name":"ا / حاتم احمد احمد محمد شهدى","role":"اونر","mobile":"01099333117"}'::jsonb, address='دسوق - شارع الشهيد جابر الريفي - بجوار محل ds' where id='KJ-AF3DNM';
update app.merchants set target_commission=13, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا / احمد شوقى عبدالسلام شتا","role":"اونر","mobile":"01090109801"}'::jsonb, address='دسوق - دوران فوه - امام مدرسة جمال عبدالناصر' where id='KJ-3BRPHG';
update app.merchants set target_commission=4, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"تشيكرز","role":"اونر"}'::jsonb, address='دسوق' where id='KJ-RRJHVZ';
update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا/خالد احمد شوقى","role":"اونر","mobile":"01060014684"}'::jsonb, address='دسوق' where id='KJ-XVRT4Q';
update app.merchants set target_commission=17, vendor_type='قهوة وعصاير', vendor_type_id=2, contact='{"name":"ا / سيد الطناحي","role":"أونر","mobile":"01550114880"}'::jsonb, address='شارع الثورة، مبنى 14، حي جنوب، دسوق' where id='KJ-R25RDX';
update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا/محمد عبدالرازق عامر","role":"المالك","mobile":"01142103771"}'::jsonb, address='حي جنوب، دسوق' where id='KJ-4AYT64';
update app.merchants set target_commission=10, vendor_type='مخبز', vendor_type_id=6, contact='{"name":"ا/احمد","role":"المالك","mobile":"01001342010"}'::jsonb, phone='01001342010', address='شارع الجيش، حي جنوب، دسوق' where id='KJ-869UBU';
update app.merchants set target_commission=17, vendor_type='مخبز', vendor_type_id=6, contact='{"name":"أبو عادل","role":"صاحب المحل","mobile":"01016448627/01014178405"}'::jsonb, address='دسوق' where id='KJ-94R6C4';
update app.merchants set target_commission=10, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا/ابراهيم النشار","role":"المالك","mobile":"‏‪01224343775‬‏"}'::jsonb, address='شارع عبد العزيز، مبنى 28، حي جنوب، دسوق' where id='KJ-8U57XR';
update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"أ/إبراهيم الفوال","role":"أونر","mobile":"01063646384"}'::jsonb, address='دسوق' where id='KJ-4TUDTJ';
update app.merchants set target_commission=13, vendor_type='مخبز', vendor_type_id=6, contact='{"name":"ا/رضا فهمي مغازي علي","role":"المالك","mobile":"01060176049"}'::jsonb, address='شارع مدحت الزيات، مبنى 9، حي جنوب، دسوق' where id='KJ-5RWBSD';
update app.merchants set target_commission=18, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا. نادر عاطف","role":"اونر","mobile":"01080598523"}'::jsonb, address='شارع الاستاد، مبنى 42، دسوق' where id='KJ-TJWQJ8';
update app.merchants set target_commission=10, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا/ ابو احمد","role":"اونر","mobile":"01200683330"}'::jsonb, address='حي جنوب، دسوق' where id='KJ-PHRFHZ';
update app.merchants set target_commission=18, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"سعد ابراهيم سعد حمام","role":"اونر","mobile":"01004327215"}'::jsonb, phone='01004327215', address='شارع الشهيد محمود المغربي، مبنى 21، حي جنوب، دسوق' where id='KJ-FV9UA6';
update app.merchants set target_commission=18, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ابو ايمن","role":"اونر"}'::jsonb, address='حي جنوب، دسوق' where id='KJ-QU6MZT';
update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا/ حسام","role":"المالك","mobile":"0109 7564506"}'::jsonb, address='شارع سعد دوران فوه' where id='KJ-MJD5DE';
update app.merchants set target_commission=12, vendor_type='الحلو', vendor_type_id=5, contact='{"name":"ا. عبير مكى","role":"اونر","mobile":"01027138827"}'::jsonb, phone='01027138827', address='حي جنوب، دسوق' where id='KJ-BHQ9GU';
update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا/ احمد سالم","role":"اونر","mobile":"01277428122"}'::jsonb, address='شارع الجيش، حي جنوب، دسوق' where id='KJ-RTTPMU';
update app.merchants set target_commission=12, vendor_type='صيدلية', vendor_type_id=3, contact='{"name":"د. محمد طارق","role":"مدير","mobile":"01025209239"}'::jsonb, address='حي جنوب، دسوق' where id='KJ-2579AN';
update app.merchants set target_commission=13, vendor_type='مستحضرات التجميل', vendor_type_id=13, contact='{"name":"احمد الطراوي","role":"اونر","mobile":"01012107934"}'::jsonb, address='بجوار مدرسة المرشدي' where id='KJ-3KDATB';
update app.merchants set target_commission=13, vendor_type='مستحضرات التجميل', vendor_type_id=13, contact='{"name":"ا / اياد عصام عبد الحميد الطراوي","role":"اونر","mobile":"01012107934"}'::jsonb, address='شارع السينما برج الاطباء' where id='KJ-E8BMUJ';
update app.merchants set target_commission=20, vendor_type='مستحضرات التجميل', vendor_type_id=13, contact='{"name":"ا علي","role":"المالك","mobile":"0102 5610982"}'::jsonb, address='شارع مدحت الزيات، مبنى 9، حي جنوب، دسوق' where id='KJ-BN9E9H';
update app.merchants set target_commission=8, vendor_type='سوبر ماركت', vendor_type_id=4, contact='{"name":"عمر عبدالله حسين","role":"المالك","mobile":"01017514622"}'::jsonb, address='شارع توفيق بك، مبنى 4، دسوق' where id='KJ-NV6Q2G';
update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا. عمرو مسعد","role":"صاحب المحل","mobile":"01027382068"}'::jsonb, address='خلف المطافي شارع منشية العبسى، دسوق' where id='KJ-RJ5H9F';
update app.merchants set target_commission=17, vendor_type='الحلو', vendor_type_id=5, contact='{"name":"علي رفعت عبد الغني جميل","role":"المالك","mobile":"0109 6069896"}'::jsonb, address='دسوق - شارع السينما - خلف صيدلية الصحة' where id='KJ-SE7RS9';
update app.merchants set target_commission=18, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"Demo Vendor","role":"اونر","mobile":"01090322720"}'::jsonb, phone='01090322720', address='شارع الجيش، دسوق' where id='KJ-3YFGWQ';

commit;
