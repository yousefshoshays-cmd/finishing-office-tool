-- ════════════════════════════════════════════════════════════════════════════
--  ١٩ — اختيار العميل لطراز التصميم
--
--  لماذا إجراء على الخادم ولا نكتب من البوابة مباشرةً؟
--  لأن البوابة تعمل بمفتاح عام يراه أي شخص يفتح الصفحة. فلو كانت تكتب في
--  جدول البيانات مباشرةً لاستطاع أي زائر أن يكتب في أي مشروع. ولذلك كل ما
--  تفعله البوابة يمرّ بإجراء يُعيد التوثيق بنفسه ويكتب حقلًا واحدًا بعينه.
--
--  وهذا الإجراء يكتب designChoice وحده داخل سجلّ المشروع — لا يمسّ حرفًا
--  غيره. حتى لو أُسيء استعماله، أقصى ما يمكن فعله تغيير طراز اختاره العميل،
--  وهو ما يملكه العميل أصلًا.
--
--  آمن التكرار: شغّله مرّة أو عشرًا، النتيجة واحدة.
-- ════════════════════════════════════════════════════════════════════════════

create or replace function public.portal_set_style(
  p_username text,
  p_password text,
  p_style_id text,
  p_note     text default ''
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  rec     client_accounts%rowtype;
  cur     jsonb;
  choice  jsonb;
begin
  --  ١) التوثيق — بنفس قواعد الدخول، لا أضعف منها
  select * into rec from client_accounts ca
   where ca.username = upper(trim(p_username)) and ca.active;
  if not found then raise exception 'اسم المستخدم أو كلمة السر غير صحيحة'; end if;
  if rec.password_hash <> crypt(p_password, rec.password_hash) then
    raise exception 'اسم المستخدم أو كلمة السر غير صحيحة';
  end if;

  --  ٢) المقاول لا يختار طرازًا — هذا باب العميل وحده
  if rec.kind <> 'client' then
    raise exception 'هذا الإجراء للعميل وحده';
  end if;

  --  ٣) قائمة سماح للطرازات.
  --     لماذا لا نقبل أي نصّ؟ لأن حقلًا حرًّا يكتبه الزائر يصير مخزنًا
  --     لما يشاء — نصًّا طويلًا أو شيفرة تُعرض لاحقًا في شاشة المكتب.
  if p_style_id is null or p_style_id not in
     ('modern','minimal','neoclassic','classic','scandi','industrial','arabic','boho') then
    raise exception 'طراز غير معروف';
  end if;

  select value into cur from kv where org_id = rec.org_id and key = rec.client_key;
  if cur is null then raise exception 'المشروع لم يعد موجودًا'; end if;

  choice := jsonb_build_object(
    'styleId', p_style_id,
    'note',    left(coalesce(p_note, ''), 500),
    'by',      'client',
    'at',      to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  );

  --  ٤) الكتابة: حقل واحد، بالدمج لا بالاستبدال.
  --     jsonb_set على المستوى الأعلى يُبقي كل ما عداه كما هو — فلا يضيع
  --     عمل المكتب إن كان يكتب في نفس اللحظة من الكمبيوتر.
  update kv
     set value = jsonb_set(cur, '{designChoice}', choice, true)
   where org_id = rec.org_id and key = rec.client_key;

  return choice;
end $$;

do $$
begin
  revoke all on function public.portal_set_style(text, text, text, text) from public;
  if exists (select 1 from pg_roles where rolname='anon') then
    grant execute on function public.portal_set_style(text, text, text, text) to anon;
  end if;
  if exists (select 1 from pg_roles where rolname='authenticated') then
    grant execute on function public.portal_set_style(text, text, text, text) to authenticated;
  end if;
end $$;
