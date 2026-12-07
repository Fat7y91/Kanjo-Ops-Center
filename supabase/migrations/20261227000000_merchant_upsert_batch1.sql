begin;

/* ─────────────────────────────────────────────────────────────────────────
 * Merchant upsert — batch 1 (27 approved vendors).
 *
 * Aligns the 27 vendors from the onboarding sheet with app.merchants. Rows are
 * matched by their V2 slug id (kj-* rows), then by normalized name, then by
 * case-insensitive name — never by raw name alone, so the three genuinely new
 * vendors are inserted while the other 24 are updated in place. Existing
 * counterparties (e.g. طأطأ) and V2 contracts are left untouched; only the
 * commission target, category, contact, phone and address are reconciled.
 *
 * vendor_type_id follows the dashboard VENDOR_TYPE_SEED numbering (1..15) that
 * already backs the existing rows, not app.vendor_types.id. Every vendor is in
 * دسوق, so city_id is pinned to city-desouk. normalized_name is folded with the
 * same rules as src/lib/search/normalize.ts so search stays consistent. Inserts
 * carry deterministic ids and ON CONFLICT DO NOTHING, so a re-run is a no-op.
 * ───────────────────────────────────────────────────────────────────────── */

update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"بسمه السيد مرسي","role":"اونر","mobile":"01212521408"}'::jsonb, updated_at=now(), phone='01212521408' where id='KJ-WEBJVE';
insert into app.merchants (id,name,normalized_name,vendor_type_id,vendor_type,city_id,target_commission,phone,address,contact,updated_at) values ('KJ-612F4A','مطعم و كافيه مراسي','مطعم و كافيه مراسي',1,'مطعم','city-desouk',7,'01028854848','دسوق - الميدان الابراهيمي','{"name":"أ / إبراهيم متولي","role":"اونر","mobile":"01028854848"}'::jsonb,now()) on conflict (id) do nothing;
insert into app.merchants (id,name,normalized_name,vendor_type_id,vendor_type,city_id,target_commission,phone,address,contact,updated_at) values ('KJ-BAF6E4','Healthy Meals','healthy meals',1,'مطعم','city-desouk',20,'01226809441','شارع 16 عمارة الفخراني امام جامع التقوه جنب محل فراخ','{"name":"منه هشام احمد الغريب","role":"اونر","mobile":"01226809441"}'::jsonb,now()) on conflict (id) do nothing;
update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"خالد","role":"اونر","mobile":"01066328799"}'::jsonb, updated_at=now(), phone='01066328799' where id='KJ-29XW7F';
update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا. حماده مراد عبدالخالق","mobile":"01011892953","role":"اونر"}'::jsonb, updated_at=now(), phone='01011892953', address='دسوق' where id='m-afcc580c';
insert into app.merchants (id,name,normalized_name,vendor_type_id,vendor_type,city_id,target_commission,phone,address,contact,updated_at) values ('KJ-F624CD','WROOD cosmetics','wrood cosmetics',13,'مستحضرات التجميل','city-desouk',20,'01027535619','دسوق شارع الموقف القديم بعد الرحماني عند مسجد سعد الامام','{"name":"إسراء نعمت الله","role":"اونر","mobile":"01027535619"}'::jsonb,now()) on conflict (id) do nothing;
update app.merchants set target_commission=5, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"اسلام","mobile":"01094302241","role":"اونر"}'::jsonb, updated_at=now(), phone='01094302241' where id='KJ-MSJSDC';
update app.merchants set target_commission=10, vendor_type='الحلو', vendor_type_id=5, contact='{"name":"ا. عبدالله حرفوش","role":"اونر"}'::jsonb, updated_at=now() where id='KJ-SGHUQ4';
update app.merchants set target_commission=5, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا. طارق دحروج","role":"شريك","mobile":"01019632727"}'::jsonb, updated_at=now(), phone='01019632727' where id='KJ-Q7CNYA';
update app.merchants set target_commission=15, vendor_type='الحلو', vendor_type_id=5, contact='{"name":"أ/ محمد الصعيدي","role":"شريك","mobile":"01140305060"}'::jsonb, updated_at=now(), phone='01140305060', address='شارع احمد شوقى، حي جنوب، دسوق' where id='KJ-NWRC6P';
update app.merchants set target_commission=10, vendor_type='مخبز', vendor_type_id=6, contact='{"name":"ا. محمود حسين","role":"صاحب المحل","mobile":"01022051713"}'::jsonb, updated_at=now(), phone='01022051713', address='شارع الجيش امام بوابه دمشق' where id='KJ-37CKK7';
update app.merchants set target_commission=3, vendor_type='سوبر ماركت', vendor_type_id=4, contact='{"name":"أ-محمد دربالة","role":"اونر","mobile":"01555777317"}'::jsonb, updated_at=now(), phone='01555777317', address='هاتف بديل: 01040491882' where id='KJ-A2DZE4';
update app.merchants set target_commission=3, vendor_type='سوبر ماركت', vendor_type_id=4, contact='{"name":"أ-محمد دربالة","role":"اونر","mobile":"01007600214"}'::jsonb, updated_at=now(), phone='01007600214', address='دسوق - شارع الشركات - امام مستشفى الامومة' where id='KJ-AQ5QHQ';
update app.merchants set target_commission=8, vendor_type='قهوة وعصاير', vendor_type_id=2, contact='{"name":"استاذ محمد عثمان","role":"شريك","mobile":"01229428642"}'::jsonb, updated_at=now(), phone='01229428642' where id='KJ-VA8EE8';
update app.merchants set target_commission=18, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"علي جميل","role":"اونر","mobile":"01200697471"}'::jsonb, updated_at=now(), phone='01200697471' where id='KJ-43R7R7';
update app.merchants set target_commission=20, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"محمد عليبة","role":"المالك","mobile":"01099366495"}'::jsonb, updated_at=now(), phone='01099366495', address='30, شارع الثورة, حي جنوب, دسوق, كفر الشيخ, 33611, مصر' where id='KJ-DMBTFA';
update app.merchants set target_commission=0, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"أ/ عادل","mobile":"01015878718","role":"اونر"}'::jsonb, updated_at=now(), phone='01015878718', address='دسوق كفر الشيخ' where id='KJ-YAJE87';
update app.merchants set target_commission=15, vendor_type='موبايلات واكسسوارات', vendor_type_id=15, contact='{"name":"ا / محمود القزاز","role":"اونر","mobile":"01210200545"}'::jsonb, updated_at=now(), phone='01210200545', address='شارع الشركات، حي شمال، دسوق' where id='KJ-5UG2D7';
update app.merchants set target_commission=12, vendor_type='صيدلية', vendor_type_id=3, contact='{"name":"د/محمد التهامي","role":"المالك","mobile":"01028985559"}'::jsonb, updated_at=now(), phone='01028985559', address='3, شارع عبده زغلول, شياخة عبده زعلوك (عزب), دسوق, كفر الشيخ, 33611, مصر' where id='KJ-VCZTWS';
update app.merchants set target_commission=11, vendor_type='خضار وفاكهة', vendor_type_id=8, contact='{"name":"ا / محمود ابو عيسى","role":"المالك","mobile":"01000907617"}'::jsonb, updated_at=now(), address='دسوق - الكشلة' where id='KJ-6HPBS7';
update app.merchants set target_commission=15, vendor_type='أدوات كهربائية', vendor_type_id=12, contact='{"name":"ا/ محمود الجزايرلي","role":"اونر","mobile":"01002660092"}'::jsonb, updated_at=now(), phone='01002660092', address='طريق دمنهور, دسوق، دسوق' where id='KJ-FWQX73';
update app.merchants set target_commission=20, vendor_type='مكتبات وهدايا', vendor_type_id=10, contact='{"name":"ا / احمد حليم","role":"المالك","mobile":"01207032274"}'::jsonb, updated_at=now(), address='دسوق - شارع السينما - بجوار برج الاطباء' where id='KJ-G8TXCJ';
update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا/ حماده محمود عبد الرحيم","role":"اونر","mobile":"01019927726"}'::jsonb, updated_at=now(), address='شارع سيدى ابراهيم الدسوقي، مبنى 135، حي جنوب، دسوق' where id='KJ-EFZ2V2';
update app.merchants set target_commission=10, vendor_type='محمصة وعطارة', vendor_type_id=9, contact='{"name":"ا/ايمن العبسي","role":"اونر","mobile":"01010396609"}'::jsonb, updated_at=now(), phone='01010396609', address='شارع سعد زغلول, حي جنوب, دسوق, كفر الشيخ, 33611, مصر' where id='KJ-NZE8DN';
update app.merchants set target_commission=15, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"ا / رامي جمال هارون","role":"مالك","mobile":"01097993921"}'::jsonb, updated_at=now(), address='دسوق - الميدان الابراهيمي - شارع الشهيد جابر الريفي - بجوار مشويات الجنايني' where id='KJ-4962MZ';
update app.merchants set target_commission=10, vendor_type='قهوة وعصاير', vendor_type_id=2, contact='{"name":"ا / صلاح سالم عامر","role":"المالك","mobile":"01001064043"}'::jsonb, updated_at=now(), address='دسوق - شارع المهدي متفرع من شارع السينما' where id='KJ-QNRAZH';
update app.merchants set target_commission=10, vendor_type='مطعم', vendor_type_id=1, contact='{"name":"احمد","mobile":"01108250486","role":"اونر"}'::jsonb, updated_at=now(), phone='01108250486', address='دسوق الميدان الإبراهيمي – بجوار المطافي' where id='KJ-GS7QRN';

commit;
